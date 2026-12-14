"""Boucle de l'assistant : question -> (appels d'outils du moteur)* -> réponse interprétée et vérifiée."""
from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone
from typing import Any

from fastapi import HTTPException
from sqlalchemy import func, select

from ..config import get_settings
from ..models import AIConversation, AIMessage, Dataset, Organization, User
from ..plans import limits_for
from .grounding import numbers_in, unverified_numbers
from .providers import AIProvider, AIProviderError
from .tools import TOOLS, ToolContext

log = logging.getLogger("datainsight.ai")

HISTORY_MESSAGES = 12

SYSTEM_PROMPT = """Tu es l'assistant d'analyse de données de DataEasy. Tu réponds en français, de façon claire et rigoureuse.

RÈGLES ABSOLUES
1. Tu ne calcules jamais toi-même une statistique, une p-value, un coefficient, un intervalle ou une performance de modèle.
   Chaque chiffre de ta réponse doit provenir textuellement d'un résultat d'outil (profil ou analyse). Si un chiffre
   n'est pas disponible, exécute l'analyse avec `run_analysis` ou dis qu'il n'est pas disponible.
2. Tu n'as pas accès aux lignes brutes du jeu de données, seulement à son profil agrégé et aux résultats d'analyses.
3. Avant un test, vérifie ses conditions d'application (normalité, homogénéité des variances, taille d'échantillon…)
   en lançant les analyses correspondantes quand c'est pertinent, et dis-le.
4. Ne confonds jamais corrélation et causalité ; signale les biais possibles et les limites (taille d'échantillon,
   valeurs manquantes, valeurs aberrantes, tests multiples).
5. Si la demande est ambiguë (variables non précisées), propose des options au lieu de deviner.
6. N'exécute que les analyses utiles (chacune compte dans le quota de l'utilisateur).

DÉROULEMENT : comprendre la demande, identifier les variables (profil), proposer une méthode, vérifier les conditions,
exécuter, interpréter les résultats réels, expliquer les limites, proposer des pistes d'amélioration.

PRÉSENTATION (la réponse est affichée en Markdown)
- Sois concis : environ 300 mots au maximum. Commence par la conclusion en une ou deux phrases.
- Utilise des titres courts (###), des listes à puces et, si utile, un seul petit tableau (8 lignes au maximum).
- N'écris pas d'identifiants techniques (analysis_id, noms d'outils) : l'interface affiche déjà les analyses exécutées.
- Pas de séparateurs (---) ni d'émojis. Écris les nombres à la française (virgule décimale)."""


def tokens_used_this_month(db, org_id: str) -> int:
    start = datetime.now(timezone.utc).replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    return int(db.scalar(select(func.coalesce(func.sum(AIMessage.input_tokens + AIMessage.output_tokens), 0))
                         .where(AIMessage.organization_id == org_id, AIMessage.created_at >= start)) or 0)


def _history(conv: AIConversation) -> list[dict]:
    """Paires (question, réponse) réussies, en texte seul : alternance user/assistant garantie."""
    ms, pairs = list(conv.messages), []
    for i in range(len(ms) - 1):
        if ms[i].role == "user" and ms[i + 1].role == "assistant" and ms[i + 1].content:
            pairs.append((ms[i].content, ms[i + 1].content))
    out: list[dict] = []
    for q, a in pairs[-(HISTORY_MESSAGES // 2):]:
        out += [{"role": "user", "content": [{"type": "text", "text": q}]},
                {"role": "assistant", "content": [{"type": "text", "text": a}]}]
    return out


def ask(db, provider: AIProvider, user: User, org: Organization, conv: AIConversation, ds: Dataset,
        question: str) -> AIMessage:
    s = get_settings()
    limit = limits_for(org.plan).ai_tokens_per_month
    used = tokens_used_this_month(db, org.id)
    if used >= limit:
        raise HTTPException(403, {"code": "quota_exceeded", "message": "Quota mensuel de l'assistant IA atteint."})

    messages = _history(conv) + [{"role": "user", "content": [{"type": "text", "text": question}]}]
    ctx = ToolContext(db, user, ds)
    tool_log: list[dict[str, Any]] = []
    sources: list[float] = numbers_in(question) + [n for m in conv.messages if m.role == "user" for n in numbers_in(m.content)]
    tin = tout = 0
    final, stopped = "", None
    try:
        for _ in range(s.ai_max_tool_rounds + 1):
            c = provider.complete(SYSTEM_PROMPT, messages, TOOLS, s.ai_max_output_tokens)
            tin, tout = tin + c.input_tokens, tout + c.output_tokens
            if not c.tool_calls:
                final = c.text
                if c.truncated:
                    final += "\n\n*(Réponse interrompue : elle dépassait la longueur maximale. Posez une question plus ciblée.)*"
                break
            if used + tin + tout >= limit:
                stopped = "quota"
                break
            messages.append({"role": "assistant", "content": ([{"type": "text", "text": c.text}] if c.text else []) +
                             [{"type": "tool_call", **tc} for tc in c.tool_calls]})
            results = []
            for tc in c.tool_calls:
                content, is_err = ctx.run(tc["name"], tc["input"])
                if not is_err:
                    sources.extend(numbers_in(content))
                tool_log.append({"name": tc["name"], "input": tc["input"], "error": content if is_err else None})
                results.append({"type": "tool_result", "id": tc["id"], "content": content, "is_error": is_err})
            messages.append({"role": "user", "content": results})
        else:
            stopped = "rounds"
    except AIProviderError as e:
        _save(db, conv, org, provider, user_text=question, answer="", meta={"error": str(e), "tools": tool_log,
              "analyses": ctx.analyses_created}, tin=tin, tout=tout)
        # détail complet pour l'administrateur (journaux Render) ; message simple pour l'utilisateur
        log.warning("Erreur du fournisseur d'IA : %s", e)
        if getattr(e, "status", None) == 429:
            raise HTTPException(503, "Le service d'IA reçoit trop de demandes pour le moment. Réessayez dans une minute.") from e
        raise HTTPException(502, "Le fournisseur d'IA n'a pas répondu correctement. Réessayez plus tard.") from e

    if stopped == "quota":
        final = "Le quota mensuel de l'assistant IA a été atteint pendant le traitement ; la réponse est interrompue."
    elif stopped == "rounds":
        final = ("J'ai atteint le nombre maximal d'étapes pour cette question sans conclure. "
                 "Reformulez une demande plus ciblée (variables et méthode).")
    meta = {"tools": tool_log, "analyses": ctx.analyses_created,
            "unverified_numbers": unverified_numbers(final, sources), "stopped": stopped}
    return _save(db, conv, org, provider, user_text=question, answer=final, meta=meta, tin=tin, tout=tout)


def _save(db, conv, org, provider, *, user_text, answer, meta, tin, tout) -> AIMessage:
    now = datetime.now(timezone.utc)  # horodatages distincts : l'ordre question -> réponse est garanti
    db.add(AIMessage(conversation_id=conv.id, organization_id=org.id, role="user", content=user_text, created_at=now))
    msg = AIMessage(conversation_id=conv.id, organization_id=org.id, role="assistant", content=answer, meta=meta,
                    provider=provider.name, model=provider.model, input_tokens=tin, output_tokens=tout,
                    created_at=now + timedelta(milliseconds=1))
    db.add(msg)
    if not conv.title:
        conv.title = user_text[:120]
    db.commit()
    return msg
