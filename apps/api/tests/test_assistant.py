"""Assistant IA testé SANS fournisseur réel : un fournisseur scripté rejoue des réponses (appels d'outils puis texte).
Les adaptateurs Anthropic/OpenAI sont testés avec des clients factices qui renvoient de vrais objets des SDK."""
import json

import pytest

from app.ai import grounding
from app.ai.providers import AnthropicProvider, Completion, OpenAIProvider, ToolSpec, set_provider_override
from app.db import SessionLocal
from app.models import AIMessage, Analysis

from .conftest import make_client, register, set_plan, upload_csv

CSV = "groupe,valeur,etiquette\n" + "\n".join(
    f"{'A' if i % 2 else 'B'},{10 + (i % 7)},Confidentiel-ABC" for i in range(30))


class Scripted:
    name, model = "fake", "fake-model"

    def __init__(self, steps):
        self.steps, self.seen = list(steps), []

    def complete(self, system, messages, tools, max_tokens):
        self.seen.append(json.loads(json.dumps(messages)))
        step = self.steps.pop(0)
        return step(messages) if callable(step) else step


@pytest.fixture(autouse=True)
def _reset_provider():
    yield
    set_provider_override(None)


def _setup(c):
    register(c)
    pid = c.post("/projects", json={"name": "p"}).json()["id"]
    ds = upload_csv(c, pid, CSV).json()
    conv = c.post("/ai/conversations", json={"dataset_id": ds["id"]}).json()
    return ds, conv


def _last_result(messages):
    return json.loads(messages[-1]["content"][-1]["content"])


def test_status_consent_and_configuration(client):
    ds, conv = _setup(client)
    st = client.get("/ai/status").json()
    assert st["configured"] is False and st["consent"] is False and st["tokens"]["used"] == 0
    url = f"/ai/conversations/{conv['id']}/messages"
    r = client.post(url, json={"question": "Analyse"})
    assert r.status_code == 403 and r.json()["detail"]["code"] == "ai_consent_required"
    assert client.post("/ai/consent", json={"accept": True}).json() == {"consent": True}
    assert client.post(url, json={"question": "Analyse"}).status_code == 503  # pas de fournisseur configuré
    assert client.post("/ai/consent", json={"accept": False}).json() == {"consent": False}
    assert client.post(url, json={"question": "Analyse"}).status_code == 403


def test_tool_loop_runs_real_engine_and_flags_invented_numbers(client):
    ds, conv = _setup(client)
    client.post("/ai/consent", json={"accept": True})

    def final(messages):
        res = _last_result(messages)["result"]
        mean = res["valeur"]["mean"]
        return Completion(f"La moyenne de valeur est {mean:.3f}. Le R² vaut 0,734.", [], 50, 20)

    fake = Scripted([
        Completion("", [{"id": "t1", "name": "get_dataset_profile", "input": {}}], 100, 10),
        Completion("", [{"id": "t2", "name": "run_analysis",
                         "input": {"kind": "descriptive", "params": {"columns": ["valeur"]}}}], 120, 15),
        final,
    ])
    set_provider_override(fake)
    r = client.post(f"/ai/conversations/{conv['id']}/messages", json={"question": "Décris la variable valeur"})
    assert r.status_code == 200, r.text
    m = r.json()
    assert m["tokens"] == 100 + 10 + 120 + 15 + 50 + 20
    assert [t["name"] for t in m["meta"]["tools"]] == ["get_dataset_profile", "run_analysis"]
    assert m["meta"]["unverified_numbers"] == ["0,734"]  # inventé -> signalé ; la moyenne calculée ne l'est pas
    with SessionLocal() as db:
        assert db.get(Analysis, m["meta"]["analyses"][0]["id"]).kind == "descriptive"
    # aucune valeur brute (étiquette de ligne) n'a été transmise au fournisseur
    assert "Confidentiel-ABC" not in json.dumps(fake.seen)
    assert client.get("/usage").json()["ai_tokens_per_month"]["used"] == m["tokens"]
    conv_full = client.get(f"/ai/conversations/{conv['id']}").json()
    assert [x["role"] for x in conv_full["messages"]] == ["user", "assistant"]


def test_tool_errors_returned_to_model_and_plan_enforced(client):
    ds, conv = _setup(client)
    client.post("/ai/consent", json={"accept": True})
    fake = Scripted([
        Completion("", [{"id": "a", "name": "run_analysis",
                         "input": {"kind": "ttest_independent", "params": {"value": "valeur", "group": "groupe"}}}], 5, 5),
        Completion("", [{"id": "b", "name": "run_analysis",
                         "input": {"kind": "descriptive", "params": {"columns": ["inexistante"]}}}], 5, 5),
        Completion("", [{"id": "c", "name": "outil_pirate", "input": {}}], 5, 5),
        Completion("Je ne peux pas faire ce test avec votre offre.", [], 5, 5),
    ])
    set_provider_override(fake)
    m = client.post(f"/ai/conversations/{conv['id']}/messages", json={"question": "t-test"}).json()
    errs = [t["error"] for t in m["meta"]["tools"]]
    assert all(errs) and "offre" in errs[0] and "Outil inconnu" in errs[2]
    assert m["meta"]["analyses"] == []
    # sur une offre payante, le même appel passe
    set_plan(client.get("/auth/me").json()["organization_id"], "STARTER")
    set_provider_override(Scripted([
        Completion("", [{"id": "a", "name": "run_analysis",
                         "input": {"kind": "ttest_independent", "params": {"value": "valeur", "group": "groupe"}}}], 5, 5),
        Completion("OK", [], 5, 5)]))
    m2 = client.post(f"/ai/conversations/{conv['id']}/messages", json={"question": "t-test"}).json()
    assert m2["meta"]["analyses"][0]["kind"] == "ttest_independent"


def test_history_sent_as_alternating_pairs(client):
    ds, conv = _setup(client)
    client.post("/ai/consent", json={"accept": True})
    fake = Scripted([Completion("R1", [], 1, 1), Completion("R2", [], 1, 1)])
    set_provider_override(fake)
    url = f"/ai/conversations/{conv['id']}/messages"
    client.post(url, json={"question": "Q1"})
    client.post(url, json={"question": "Q2"})
    roles = [m["role"] for m in fake.seen[1]]
    texts = [m["content"][0]["text"] for m in fake.seen[1]]
    assert roles == ["user", "assistant", "user"] and texts == ["Q1", "R1", "Q2"]


def test_token_quota_and_isolation(client):
    ds, conv = _setup(client)
    client.post("/ai/consent", json={"accept": True})
    set_provider_override(Scripted([Completion("x", [], 19_000, 2_000)]))
    url = f"/ai/conversations/{conv['id']}/messages"
    assert client.post(url, json={"question": "Q"}).status_code == 200
    r = client.post(url, json={"question": "Q"})  # FREE : 20 000 tokens/mois
    assert r.status_code == 403 and r.json()["detail"]["code"] == "quota_exceeded"
    other = make_client()
    register(other, "b@example.com")
    assert other.get(f"/ai/conversations/{conv['id']}").status_code == 404
    assert other.post(f"/ai/conversations/{conv['id']}/messages", json={"question": "x"}).status_code == 404
    assert other.post("/ai/conversations", json={"dataset_id": ds["id"]}).status_code == 404
    assert other.post("/ai/consent", json={"accept": True}).status_code == 200  # sa propre organisation


def test_rounds_limit(client, monkeypatch):
    from app.config import get_settings
    monkeypatch.setattr(get_settings(), "ai_max_tool_rounds", 2)
    ds, conv = _setup(client)
    client.post("/ai/consent", json={"accept": True})
    loop = Completion("", [{"id": "x", "name": "list_previous_analyses", "input": {}}], 1, 1)
    set_provider_override(Scripted([loop] * 3))
    m = client.post(f"/ai/conversations/{conv['id']}/messages", json={"question": "Q"}).json()
    assert m["meta"]["stopped"] == "rounds"


# --------------------------------------------------------------------------- vérification des chiffres
def test_grounding():
    src = [0.73412, 12.5, 0.000123, 250.0]
    assert grounding.unverified_numbers("R² = 0,734 ; moyenne 12,5 ; p = 1.23e-4 ; n = 250", src) == []
    assert grounding.unverified_numbers("soit 73,4 % de variance expliquée", src) == []
    assert grounding.unverified_numbers("au seuil de 0,05 avec 3 groupes (IC 95 %)", src) == []
    assert grounding.unverified_numbers("coefficient 4,27 et n = 312", src) == ["4,27", "312"]
    assert grounding.unverified_numbers("colonne x2 et var_3", src) == []
    # fragments d'identifiants (UUID) ressemblant à une notation scientifique : ignorés sans erreur
    assert grounding.numbers_in("id 3f2a-123e45678") == []
    assert grounding.unverified_numbers("voir 123e45678 et 9e999", src) == []


# --------------------------------------------------------------------------- adaptateurs fournisseurs
TOOLS = [ToolSpec("get_dataset_profile", "d", {"type": "object", "properties": {}})]
NEUTRAL = [
    {"role": "user", "content": [{"type": "text", "text": "Q"}]},
    {"role": "assistant", "content": [{"type": "text", "text": "je regarde"},
                                      {"type": "tool_call", "id": "c1", "name": "get_dataset_profile", "input": {}}]},
    {"role": "user", "content": [{"type": "tool_result", "id": "c1", "content": "{}", "is_error": False}]},
]


def test_anthropic_adapter():
    from anthropic.types import Message

    class Fake:
        class messages:  # noqa: N801
            kw = None

            @classmethod
            def create(cls, **kw):
                cls.kw = kw
                return Message.model_validate({
                    "id": "msg_1", "type": "message", "role": "assistant", "model": "m",
                    "stop_reason": "tool_use", "stop_sequence": None,
                    "content": [{"type": "text", "text": "ok"},
                                {"type": "tool_use", "id": "tu_1", "name": "run_analysis", "input": {"kind": "descriptive"}}],
                    "usage": {"input_tokens": 11, "output_tokens": 7}})

    c = AnthropicProvider("k", "model-x", 10, client=Fake).complete("SYS", NEUTRAL, TOOLS, 100)
    assert (c.text, c.input_tokens, c.output_tokens) == ("ok", 11, 7)
    assert c.tool_calls == [{"id": "tu_1", "name": "run_analysis", "input": {"kind": "descriptive"}}]
    kw = Fake.messages.kw
    assert kw["system"] == "SYS" and kw["model"] == "model-x" and kw["tools"][0]["input_schema"]["type"] == "object"
    assert kw["messages"][1]["content"][1] == {"type": "tool_use", "id": "c1", "name": "get_dataset_profile", "input": {}}
    assert kw["messages"][2]["content"][0]["tool_use_id"] == "c1"


def test_openai_adapter():
    from openai.types.chat import ChatCompletion

    class Fake:
        class chat:  # noqa: N801
            class completions:  # noqa: N801
                kw = None

                @classmethod
                def create(cls, **kw):
                    cls.kw = kw
                    return ChatCompletion.model_validate({
                        "id": "c", "object": "chat.completion", "created": 0, "model": "m",
                        "choices": [{"index": 0, "finish_reason": "tool_calls", "message": {
                            "role": "assistant", "content": None, "tool_calls": [
                                {"id": "call_1", "type": "function",
                                 "function": {"name": "run_analysis", "arguments": "{\"kind\": \"descriptive\"}"}}]}}],
                        "usage": {"prompt_tokens": 9, "completion_tokens": 4, "total_tokens": 13}})

    c = OpenAIProvider("k", "model-y", 10, client=Fake).complete("SYS", NEUTRAL, TOOLS, 100)
    assert (c.text, c.input_tokens, c.output_tokens) == ("", 9, 4)
    assert c.tool_calls == [{"id": "call_1", "name": "run_analysis", "input": {"kind": "descriptive"}}]
    msgs = Fake.chat.completions.kw["messages"]
    assert [m["role"] for m in msgs] == ["system", "user", "assistant", "tool"]
    assert msgs[2]["tool_calls"][0]["function"]["name"] == "get_dataset_profile" and msgs[3]["tool_call_id"] == "c1"


def test_gemini_adapter_uses_compat_layer_and_sanitized_schemas():
    from openai.types.chat import ChatCompletion
    from app.ai.providers import GEMINI_OPENAI_BASE_URL, GeminiProvider
    from app.ai.tools import TOOLS

    ARGS = json.dumps({"kind": "descriptive", "params": json.dumps({"columns": ["valeur"]})})

    class Fake:
        class chat:  # noqa: N801
            class completions:  # noqa: N801
                kw = None

                @classmethod
                def create(cls, **kw):
                    cls.kw = kw
                    return ChatCompletion.model_validate({
                        "id": "c", "object": "chat.completion", "created": 0, "model": "m",
                        "choices": [{"index": 0, "finish_reason": "tool_calls", "message": {
                            "role": "assistant", "content": None, "tool_calls": [{"id": "g1", "type": "function",
                                "function": {"name": "run_analysis", "arguments": ARGS}}]}}],
                        "usage": {"prompt_tokens": 3, "completion_tokens": 2, "total_tokens": 5}})

    p = GeminiProvider("k", "gemini-model", 10, client=Fake)
    c = p.complete("SYS", NEUTRAL, TOOLS, 100)
    kw = Fake.chat.completions.kw
    assert "max_tokens" in kw and "max_completion_tokens" not in kw
    fns = {t["function"]["name"]: t["function"] for t in kw["tools"]}
    assert "parameters" not in fns["get_dataset_profile"]  # fonction sans paramètre : pas d'objet vide
    rp = fns["run_analysis"]["parameters"]
    assert "additionalProperties" not in json.dumps(kw["tools"]) and rp["properties"]["params"]["type"] == "string"
    assert c.tool_calls[0]["input"]["params"] == '{"columns": ["valeur"]}'
    assert GEMINI_OPENAI_BASE_URL == "https://generativelanguage.googleapis.com/v1beta/openai/"


def test_params_as_json_string_are_accepted(client):
    ds, conv = _setup(client)
    client.post("/ai/consent", json={"accept": True})
    set_provider_override(Scripted([
        Completion("", [{"id": "a", "name": "run_analysis",
                         "input": {"kind": "descriptive", "params": '{"columns": ["valeur"]}'}}], 1, 1),
        Completion("", [{"id": "b", "name": "run_analysis", "input": {"kind": "descriptive", "params": "{pas du json"}}], 1, 1),
        Completion("ok", [], 1, 1)]))
    m = client.post(f"/ai/conversations/{conv['id']}/messages", json={"question": "Q"}).json()
    assert m["meta"]["analyses"][0]["kind"] == "descriptive"
    assert m["meta"]["tools"][1]["error"].startswith("Paramètres JSON invalides")


def test_consent_notice_when_provider_may_train(client, monkeypatch):
    from app.config import get_settings
    register(client)
    assert client.get("/ai/status").json()["provider_notice"] is None
    monkeypatch.setattr(get_settings(), "ai_provider_may_train", True)
    assert "améliorer ses produits" in client.get("/ai/status").json()["provider_notice"]


def test_gemini_thought_signature_is_sent_back():
    """Gemini 3 exige de renvoyer la signature de raisonnement reçue sur l'appel d'outil (sinon erreur 400)."""
    from types import SimpleNamespace
    from app.ai.providers import GeminiProvider
    sent = []

    class FakeCompletions:
        def create(self, **kw):
            sent.append(kw)
            if len(sent) == 1:
                tc = SimpleNamespace(id="c1", function=SimpleNamespace(name="get_dataset_profile", arguments="{}"),
                                     model_extra={"extra_content": {"google": {"thought_signature": "SIG"}}})
                msg = SimpleNamespace(content=None, tool_calls=[tc])
            else:
                msg = SimpleNamespace(content="ok", tool_calls=None)
            return SimpleNamespace(choices=[SimpleNamespace(message=msg)],
                                   usage=SimpleNamespace(prompt_tokens=1, completion_tokens=1))

    client = SimpleNamespace(chat=SimpleNamespace(completions=FakeCompletions()))
    prov = GeminiProvider("k", "m", 5, client=client)
    from app.ai.tools import TOOLS
    first = prov.complete("sys", [{"role": "user", "content": [{"type": "text", "text": "q"}]}], TOOLS, 100)
    assert first.tool_calls[0]["extra"] == {"google": {"thought_signature": "SIG"}}
    history = [{"role": "user", "content": [{"type": "text", "text": "q"}]},
               {"role": "assistant", "content": [{"type": "tool_call", **first.tool_calls[0]}]},
               {"role": "user", "content": [{"type": "tool_result", "id": "c1", "content": "{}"}]}]
    prov.complete("sys", history, TOOLS, 100)
    wire = sent[1]["messages"]
    assistant = next(m for m in wire if m["role"] == "assistant")
    assert assistant["tool_calls"][0]["extra_content"] == {"google": {"thought_signature": "SIG"}}
