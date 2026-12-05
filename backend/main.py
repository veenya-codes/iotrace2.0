from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List, Optional, Dict, Any

app = FastAPI(title="IoTrace CAD & Simulation Engine")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class PinRef(BaseModel):
    compId: str
    pinId: str

class Waypoint(BaseModel):
    x: float
    y: float

class WireItem(BaseModel):
    id: str
    from_: PinRef
    to: PinRef
    color: str
    manualWaypoints: Optional[List[Waypoint]] = None

    class Config:
        fields = {"from_": "from"}

class ComponentItem(BaseModel):
    id: str
    catalogId: str
    customName: str
    x: float
    y: float
    rotation: int = 0

class CircuitStatePayload(BaseModel):
    components: List[ComponentItem]
    wires: List[Dict[str, Any]]

@app.get("/")
def health_check():
    return {"status": "IoTrace Python Backend Active"}

@app.post("/api/sync-circuit")
def sync_circuit(payload: CircuitStatePayload):
    # Future simulation engine hook: analyze connections & components here
    return {
        "status": "synced",
        "component_count": len(payload.components),
        "wire_count": len(payload.wires),
    }
