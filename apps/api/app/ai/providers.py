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


class AIProviderError(RuntimeError):
    """Erreur côté fournisseur (réseau, clé invalide, quota fournisseur…). Le message ne contient jamais la clé."""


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
            raise AIProviderError(f"Anthropic : {type(e).__name__}") from e
        text = "".join(b.text for b in r.content if getattr(b, "type", "") == "text")
        calls = [{"id": b.id, "name": b.name, "input": dict(b.input or {})}
                 for b in r.content if getattr(b, "type", "") == "tool_use"]
        return Completion(text, calls, r.usage.input_tokens or 0, r.usage.output_tokens or 0)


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
                calls = [{"id": b["id"], "type": "function",
                          "function": {"name": b["name"], "arguments": json.dumps(b["input"], ensure_ascii=False)}}
                         for b in m["content"] if b["type"] == "tool_call"]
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

    def complete(self, system, messages, tools, max_tokens) -> Completion:
        import openai
        try:
            r = self.client.chat.completions.create(
                model=self.model, max_completion_tokens=max_tokens, messages=self.to_wire(system, messages),
                tools=[{"type": "function", "function": {"name": t.name, "description": t.description,
                                                         "parameters": t.parameters}} for t in tools])
        except openai.APIError as e:
            raise AIProviderError(f"OpenAI : {type(e).__name__}") from e
        msg = r.choices[0].message
        calls = []
        for c in msg.tool_calls or []:
            try:
                args = json.loads(c.function.arguments or "{}")
            except json.JSONDecodeError:
                args = {"_invalid_json": c.function.arguments}
            calls.append({"id": c.id, "name": c.function.name, "input": args})
        u = r.usage
        return Completion(msg.content or "", calls, (u.prompt_tokens if u else 0) or 0, (u.completion_tokens if u else 0) or 0)


# ------------------------------------------------------------------------------------------ Sélection
_override: AIProvider | None = None  # utilisé par les tests


def set_provider_override(p: AIProvider | None) -> None:
    global _override
    _override = p


def provider_status() -> dict[str, Any]:
    s = get_settings()
    if _override is not None:
        return {"configured": True, "provider": _override.name, "model": _override.model}
    key = {"anthropic": s.anthropic_api_key, "openai": s.openai_api_key}.get(s.ai_provider, "")
    return {"configured": bool(s.ai_provider and s.ai_model and key), "provider": s.ai_provider or None,
            "model": s.ai_model or None}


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
    return None
