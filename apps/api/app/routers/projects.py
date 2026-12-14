from fastapi import APIRouter
from sqlalchemy import select

from ..deps import DB, CurrentUser, audit, get_org, get_owned
from ..models import Dataset, Project
from ..quotas import check_project_quota
from ..schemas import ProjectIn, ProjectOut, ProjectPatch
from ..storage import get_storage

router = APIRouter(prefix="/projects", tags=["projects"])


@router.get("", response_model=list[ProjectOut])
def list_projects(user: CurrentUser, db: DB):
    return db.scalars(select(Project).where(Project.organization_id == user.organization_id)
                      .order_by(Project.created_at.desc())).all()


@router.post("", response_model=ProjectOut, status_code=201)
def create_project(body: ProjectIn, user: CurrentUser, db: DB):
    check_project_quota(db, get_org(db, user))
    p = Project(organization_id=user.organization_id, name=body.name, description=body.description, created_by=user.id)
    db.add(p)
    db.flush()
    audit(db, "project.created", user, project_id=p.id)
    db.commit()
    return p


@router.get("/{project_id}", response_model=ProjectOut)
def get_project(project_id: str, user: CurrentUser, db: DB):
    return get_owned(db, Project, project_id, user.organization_id)


@router.patch("/{project_id}", response_model=ProjectOut)
def patch_project(project_id: str, body: ProjectPatch, user: CurrentUser, db: DB):
    p = get_owned(db, Project, project_id, user.organization_id)
    if body.name is not None:
        p.name = body.name
    if body.description is not None:
        p.description = body.description
    db.commit()
    return p


@router.delete("/{project_id}", status_code=204)
def delete_project(project_id: str, user: CurrentUser, db: DB):
    p = get_owned(db, Project, project_id, user.organization_id)
    storage = get_storage()
    for ds in db.scalars(select(Dataset).where(Dataset.project_id == p.id)):
        storage.delete(ds.storage_key)
    from sqlalchemy import delete
    from ..models import AIConversation, AIMessage, Report
    for rep in db.scalars(select(Report).where(Report.project_id == p.id)):
        storage.delete(rep.storage_key)
    db.execute(delete(Report).where(Report.project_id == p.id))
    from ..models import TrainedModel
    from .ml_models import delete_model_file
    for m in db.scalars(select(TrainedModel).where(TrainedModel.project_id == p.id)):
        delete_model_file(m)
    db.execute(delete(TrainedModel).where(TrainedModel.project_id == p.id))
    ds_ids = select(Dataset.id).where(Dataset.project_id == p.id)
    conv_ids = select(AIConversation.id).where(AIConversation.dataset_id.in_(ds_ids))
    db.execute(delete(AIMessage).where(AIMessage.conversation_id.in_(conv_ids)))
    db.execute(delete(AIConversation).where(AIConversation.dataset_id.in_(ds_ids)))
    audit(db, "project.deleted", user, project_id=p.id)
    db.delete(p)
    db.commit()
