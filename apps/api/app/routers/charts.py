import numpy as np
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field, ValidationError
from typing import Any

from datainsight_engine.hypothesis import AnalysisInputError
from datainsight_engine.transforms import TransformError

from ..chart_registry import CHARTS
from ..deps import DB, CurrentUser, get_owned
from ..jsonutil import to_jsonable
from ..models import Dataset
from ..services import load_dataframe
from datainsight_engine.i18n import T, TF

router = APIRouter(tags=["charts"])


class ChartIn(BaseModel):
    kind: str
    params: dict[str, Any] = Field(default_factory=dict)


@router.post("/datasets/{dataset_id}/charts")
def make_chart(dataset_id: str, body: ChartIn, user: CurrentUser, db: DB):
    ds = get_owned(db, Dataset, dataset_id, user.organization_id)
    if body.kind not in CHARTS:
        raise HTTPException(404, TF("Graphique inconnu : {0}", body.kind))
    model, fn = CHARTS[body.kind]
    try:
        params = model.model_validate(body.params)
    except ValidationError as e:
        raise HTTPException(422, e.errors(include_url=False, include_context=False, include_input=False))
    try:
        data = fn(load_dataframe(ds), params)
    except (AnalysisInputError, TransformError, ValueError, np.linalg.LinAlgError) as e:
        raise HTTPException(422, TF("Graphique impossible : {0}", e))
    return {"kind": body.kind, "data": to_jsonable(data)}
