from fastapi import APIRouter

from denta_api.routes.agent import router as agent_router
from denta_api.routes.auth import router as auth_router
from denta_api.routes.claims import router as claims_router
from denta_api.routes.kpis import router as kpis_router
from denta_api.routes.opendental import router as opendental_router
from denta_api.routes.payroll import router as payroll_router
from denta_api.routes.preview import router as preview_router
from denta_api.routes.reports import router as reports_router
from denta_api.routes.scheduling import router as scheduling_router
from denta_api.routes.surfaces import router as surfaces_router
from denta_api.routes.voice import router as voice_router
from denta_api.routes.workbench import router as workbench_router

router = APIRouter()
router.include_router(agent_router)
router.include_router(auth_router)
router.include_router(claims_router)
router.include_router(kpis_router)
router.include_router(opendental_router)
router.include_router(payroll_router)
router.include_router(preview_router)
router.include_router(reports_router)
router.include_router(scheduling_router)
router.include_router(surfaces_router)
router.include_router(voice_router)
router.include_router(workbench_router)
