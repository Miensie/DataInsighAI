"""Couche d'abstraction des fournisseurs de modèles de langage.

Format de messages neutre (indépendant du fournisseur) :
    {"role": "user" | "assistant", "content": [bloc, ...]}
    bloc = {"type": "text", "text": str}
         | {"type": "tool_call", "id": str, "name": str, "input": dict}        (assistant)
         | {"type": "tool_result", "id": str, "content": str, "is_error": bool} (user)
Ajouter un fournisseur = écrire une classe avec `complete()` et l'enregistrer dans `get_provider()`.
"""
from __future__ import annotations

import json
from dataclasses import dataclass, field
from typing import Any, Protocol

from ..config import get_settings


def _describe(e: Exception) -> tuple[int | None, str]:
    """Code HTTP et message court renvoyés par le fournisseur (jamais la clé), pour les journaux du serveur."""
    status = getattr(e, "status_code", None)
    msg = getattr(e, "message", None) or str(e)
    body = getattr(e, "body", None)
    if body and str(body) not in msg:  # Google renvoie parfois le détail seulement dans le corps
        msg = f"{msg} | {body}"
    return status, " ".join(str(msg).split())[:600]


class AIProviderError(RuntimeError):
    """Erreur côté fournisseur (réseau, clé invalide, quota fournisseur…). Le message ne contient jamais la clé."""

    def __init__(self, message: str, status: int | None = None):
        super().__init__(message)
        self.status = status


@dataclass
class ToolSpec:
    name: str
    description: str
    parameters: dict[str, Any]  # JSON Schema


@dataclass
class Completion:
    text: str
    tool_calls: list[dict[str, Any]] = field(default_factory=list)  # [{"id","name","input"}]
    input_tokens: int = 0
    output_tokens: int = 0
    truncated: bool = False  # réponse coupée par la limite de tokens de sortie


class AIProvider(Protocol):
    name: str
    model: str

    def complete(self, system: str, messages: list[dict], tools: list[ToolSpec], max_tokens: int) -> Completion: ...


# ------------------------------------------------------------------------------------------ Anthropic
class AnthropicProvider:
    name = "anthropic"

    def __init__(self, api_key: str, model: str, timeout: float, client: Any = None):
        if client is None:
            import anthropic
            client = anthropic.Anthropic(api_key=api_key, timeout=timeout)
        self.client, self.model = client, model

    @staticmethod
    def to_wire(messages: list[dict]) -> list[dict]:
        out = []
        for m in messages:
            blocks = []
            for b in m["content"]:
                if b["type"] == "text":
                    blocks.append({"type": "text", "text": b["text"]})
                elif b["type"] == "tool_call":
                    blocks.append({"type": "tool_use", "id": b["id"], "name": b["name"], "input": b["input"]})
                elif b["type"] == "tool_result":
                    blocks.append({"type": "tool_result", "tool_use_id": b["id"], "content": b["content"],
                                   "is_error": bool(b.get("is_error"))})
            out.append({"role": m["role"], "content": blocks})
        return out

    def complete(self, system, messages, tools, max_tokens) -> Completion:
        import anthropic
        try:
            r = self.client.messages.create(
                model=self.model, max_tokens=max_tokens, system=system, messages=self.to_wire(messages),
                tools=[{"name": t.name, "description": t.description, "input_schema": t.parameters} for t in tools])
        except anthropic.APIError as e:
            status, msg = _describe(e)
            raise AIProviderError(f"Anthropic : {type(e).__name__} ({status}) {msg}", status=status) from e
        text = "".join(b.text for b in r.content if getattr(b, "type", "") == "text")
        calls = [{"id": b.id, "name": b.name, "input": dict(b.input or {})}
                 for b in r.content if getattr(b, "type", "") == "tool_use"]
        return Completion(text, calls, r.usage.input_tokens or 0, r.usage.output_tokens or 0,
                          truncated=getattr(r, "stop_reason", None) == "max_tokens")


# ------------------------------------------------------------------------------- OpenAI (et compatibles)
class OpenAIProvider:
    name = "openai"

    def __init__(self, api_key: str, model: str, timeout: float, base_url: str = "", client: Any = None):
        if client is None:
            import openai
            client = openai.OpenAI(api_key=api_key, timeout=timeout, base_url=base_url or None)
        self.client, self.model = client, model

    @staticmethod
    def to_wire(system: str, messages: list[dict]) -> list[dict]:
        out: list[dict] = [{"role": "system", "content": system}]
        for m in messages:
            texts = [b["text"] for b in m["content"] if b["type"] == "text"]
            if m["role"] == "assistant":
                calls = []
                for b in m["content"]:
                    if b["type"] != "tool_call":
                        continue
                    call = {"id": b["id"], "type": "function",
                            "function": {"name": b["name"], "arguments": json.dumps(b["input"], ensure_ascii=False)}}
                    if b.get("extra"):  # ex. signature de raisonnement Gemini 3, à renvoyer telle quelle
                        call["extra_content"] = b["extra"]
                    calls.append(call)
                msg: dict = {"role": "assistant", "content": "\n".join(texts) or None}
                if calls:
                    msg["tool_calls"] = calls
                out.append(msg)
            else:
                for b in m["content"]:
                    if b["type"] == "tool_result":
                        out.append({"role": "tool", "tool_call_id": b["id"], "content": b["content"]})
                if texts:
                    out.append({"role": "user", "content": "\n".join(texts)})
        return out

    max_tokens_param = "max_completion_tokens"
    label = "OpenAI"

    def tool_schema(self, t: ToolSpec) -> dict:
        return {"type": "function", "function": {"name": t.name, "description": t.description, "parameters": t.parameters}}

    def complete(self, system, messages, tools, max_tokens) -> Completion:
        import openai
        try:
            r = self.client.chat.completions.create(
                model=self.model, messages=self.to_wire(system, messages), **{self.max_tokens_param: max_tokens},
                tools=[self.tool_schema(t) for t in tools])
        except openai.APIError as e:
            status, msg = _describe(e)
            raise AIProviderError(f"{self.label} : {type(e).__name__} ({status}) {msg}", status=status) from e
        msg = r.choices[0].message
        calls = []
        for c in msg.tool_calls or []:
            try:
                args = json.loads(c.function.arguments or "{}")
            except json.JSONDecodeError:
                args = {"_invalid_json": c.function.arguments}
            call = {"id": c.id, "name": c.function.name, "input": args}
            extra = (getattr(c, "model_extra", None) or {}).get("extra_content") or getattr(c, "extra_content", None)
            if extra:
                call["extra"] = extra
            calls.append(call)
        u = r.usage
        return Completion(msg.content or "", calls, (u.prompt_tokens if u else 0) or 0, (u.completion_tokens if u else 0) or 0,
                          truncated=getattr(r.choices[0], "finish_reason", None) == "length")


# ------------------------------------------------------------------------- Google Gemini (AI Studio)
GEMINI_OPENAI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/openai/"


def _gemini_schema(schema: dict) -> dict:
    """Adapte un JSON Schema au sous-ensemble accepté par les déclarations de fonctions Gemini :
    pas d'`additionalProperties`, et pas d'objet sans propriétés (remplacé par une chaîne JSON)."""
    out = {k: v for k, v in schema.items() if k != "additionalProperties"}
    if out.get("type") == "object" and "properties" in out:
        out["properties"] = {}
        for name, sub in schema["properties"].items():
            if sub.get("type") == "object" and not sub.get("properties"):
                out["properties"][name] = {"type": "string",
                                           "description": "Objet JSON encodé en texte, par exemple {\"columns\": [\"x\"]}"}
            else:
                out["properties"][name] = _gemini_schema(sub)
    return out


class GeminiProvider(OpenAIProvider):
    """Gemini via la couche de compatibilité OpenAI de Google (clé créée dans Google AI Studio).
    Google indique que cette compatibilité est encore en bêta ; `max_tokens` plutôt que `max_completion_tokens`."""
    name = "gemini"
    label = "Gemini"
    max_tokens_param = "max_tokens"

    def __init__(self, api_key: str, model: str, timeout: float, base_url: str = "", client: Any = None):
        super().__init__(api_key, model, timeout, base_url or GEMINI_OPENAI_BASE_URL, client)

    def tool_schema(self, t: ToolSpec) -> dict:
        fn: dict = {"name": t.name, "description": t.description}
        if t.parameters.get("properties"):  # une fonction sans paramètre n'envoie pas d'objet vide
            fn["parameters"] = _gemini_schema(t.parameters)
        return {"type": "function", "function": fn}


# ------------------------------------------------------------------------------------------ Sélection
_override: AIProvider | None = None  # utilisé par les tests


def set_provider_override(p: AIProvider | None) -> None:
    global _override
    _override = p


def provider_status() -> dict[str, Any]:
    s = get_settings()
    if _override is not None:
        return {"configured": True, "provider": _override.name, "model": _override.model,
                "provider_may_train": bool(s.ai_provider_may_train)}
    key = {"anthropic": s.anthropic_api_key, "openai": s.openai_api_key, "gemini": s.gemini_api_key}.get(s.ai_provider, "")
    return {"configured": bool(s.ai_provider and s.ai_model and key), "provider": s.ai_provider or None,
            "model": s.ai_model or None, "provider_may_train": bool(s.ai_provider_may_train)}


def get_provider() -> AIProvider | None:
    if _override is not None:
        return _override
    s = get_settings()
    if not provider_status()["configured"]:
        return None
    if s.ai_provider == "anthropic":
        return AnthropicProvider(s.anthropic_api_key, s.ai_model, s.ai_timeout_seconds)
    if s.ai_provider == "openai":
        return OpenAIProvider(s.openai_api_key, s.ai_model, s.ai_timeout_seconds, s.ai_base_url)
    if s.ai_provider == "gemini":
        return GeminiProvider(s.gemini_api_key, s.ai_model, s.ai_timeout_seconds, s.ai_base_url)
    return None
