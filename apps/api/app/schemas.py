from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=10, max_length=128)
    full_name: str = Field("", max_length=200)
    organization_name: str = Field("", max_length=200)


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(max_length=128)
    code: str | None = Field(None, max_length=20)  # double authentification (ou code de secours), si activée


class ForgotIn(BaseModel):
    email: EmailStr


class ResetIn(BaseModel):
    token: str
    new_password: str = Field(min_length=10, max_length=128)


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    email: str
    full_name: str
    role: str
    organization_id: str
    is_admin: bool = False
    email_verified: bool = True
    locale: str = "fr"
    totp_enabled: bool = False
    recovery_codes_left: int | None = None


class ProjectIn(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    description: str = Field("", max_length=2000)


class ProjectPatch(BaseModel):
    name: str | None = Field(None, min_length=1, max_length=200)
    description: str | None = Field(None, max_length=2000)


class ProjectOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    name: str
    description: str
    created_at: datetime


class DatasetOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    project_id: str
    name: str
    original_filename: str
    size_bytes: int
    n_rows: int
    n_cols: int
    transform_steps: list[Any]
    created_at: datetime


class StepIn(BaseModel):
    op: str = Field(max_length=50)
    params: dict[str, Any] = Field(default_factory=dict)


class TransformIn(BaseModel):
    steps: list[StepIn] = Field(min_length=1, max_length=20)


class AnalysisIn(BaseModel):
    kind: str
    params: dict[str, Any] = Field(default_factory=dict)


class AnalysisOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    project_id: str
    dataset_id: str
    kind: str
    params: dict[str, Any]
    result: dict[str, Any]
    engine_version: str
    created_at: datetime
