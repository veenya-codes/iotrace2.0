from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List, Dict, Any

app = FastAPI(title="IoTrace SPICE & Simulation Engine API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Later restrict to ["https://vercel.app"]
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


GRID_SIZE = 20


class PinMeta(BaseModel):
    id: str
    name: str
    label: str
    type: str
    absX: float
    absY: float
    gridX: int
    gridY: int


class ComponentPayload(BaseModel):
    id: str
    catalogId: str
    customName: str
    x: float
    y: float
    rotation: int = 0
    pins: List[PinMeta] = []


class SpiceCompileRequest(BaseModel):
    components: List[ComponentPayload]
    wires: List[Dict[str, Any]]


@app.get("/")
def health_check():
    return {"status": "IoTrace Python SPICE Engine Online", "grid_unit_px": GRID_SIZE}


@app.post("/api/sync-circuit")
def sync_circuit(payload: Dict[str, Any]):
    return {
        "status": "synced",
        "component_count": len(payload.get("components", [])),
        "wire_count": len(payload.get("wires", [])),
    }


def _sanitize_spice_name(raw: str) -> str:
    cleaned = "".join(ch if ch.isalnum() else "_" for ch in raw.upper())
    while "__" in cleaned:
        cleaned = cleaned.replace("__", "_")
    return cleaned.strip("_") or "PART"


def _is_ground_pin(pin: PinMeta) -> bool:
    lbl = pin.label.strip().upper()
    ptype = pin.type.strip().upper()
    return ptype == "GND" or lbl in {"GND", "G", "VSS", "AGND", "COM", "C(-)"}


def _grid_node_id(gx: int, gy: int) -> int:
    # Encodes positive grid coordinates into a unique SPICE integer node (e.g., (8, 12) -> 8012)
    safe_x = max(0, gx)
    safe_y = max(0, gy)
    node = safe_x * 1000 + safe_y
    return node if node > 0 else 100001
RESISTOR_VALUES = {
    "resistor_220": "220",
    "resistor_330": "330",
    "resistor_1k": "1k",
    "resistor_4k7": "4.7k",
    "resistor_10k": "10k",
}

LED_MODELS = {
    "led_red": "D_LED_RED",
    "led_green": "D_LED_GREEN",
    "led_blue": "D_LED_BLUE",
    "led_yellow": "D_LED_YELLOW",
}

@app.post("/api/generate-spice")
def generate_spice_netlist(payload: SpiceCompileRequest):
    """
    Compiles the IoTrace canvas topology into a strict SPICE netlist (.cir)
    with all descriptive comments grouped at the top and pure SPICE cards below.
    """
    parent: Dict[str, str] = {}
    pin_lookup: Dict[str, PinMeta] = {}
    comp_lookup: Dict[str, ComponentPayload] = {}
    wired_pin_keys = set()

    def find(key: str) -> str:
        if parent[key] != key:
            parent[key] = find(parent[key])
        return parent[key]

    def union(a: str, b: str):
        ra, rb = find(a), find(b)
        if ra != rb:
            parent[rb] = ra

    # 1. Register pins
    for comp in payload.components:
        comp_lookup[comp.id] = comp
        for pin in comp.pins:
            pkey = f"{comp.id}:{pin.id}"
            parent[pkey] = pkey
            pin_lookup[pkey] = pin

    # 2. Merge connected pins via wires
    for w in payload.wires:
        f_obj = w.get("from", {})
        t_obj = w.get("to", {})
        k1 = f"{f_obj.get('compId')}:{f_obj.get('pinId')}"
        k2 = f"{t_obj.get('compId')}:{t_obj.get('pinId')}"
        if k1 in parent and k2 in parent:
            union(k1, k2)
            wired_pin_keys.add(k1)
            wired_pin_keys.add(k2)

    # 3. Group pins into electrical nets
    nets: Dict[str, List[str]] = {}
    for pkey in parent:
        root = find(pkey)
        nets.setdefault(root, []).append(pkey)

    # 4. Assign strict SPICE integer nodes (0 = GND, GridX*1000+GridY for active nets)
    net_to_spice_node: Dict[str, int] = {}
    used_nodes = {0}
    nc_counter = 101

    for root, members in nets.items():
        if any(_is_ground_pin(pin_lookup[m]) for m in members):
            net_to_spice_node[root] = 0
        elif len(members) == 1:
            net_to_spice_node[root] = nc_counter
            used_nodes.add(nc_counter)
            nc_counter += 1
        else:
            sorted_members = sorted(
                members, key=lambda m: (pin_lookup[m].gridX, pin_lookup[m].gridY)
            )
            primary_pin = pin_lookup[sorted_members[0]]
            candidate = _grid_node_id(primary_pin.gridX, primary_pin.gridY)
            while candidate in used_nodes:
                candidate += 1
            used_nodes.add(candidate)
            net_to_spice_node[root] = candidate

    def get_pin_node(comp_id: str, pin_id: str) -> int:
        pkey = f"{comp_id}:{pin_id}"
        return net_to_spice_node[find(pkey)] if pkey in parent else 0

    # 5. Collect Header Comments and Pure SPICE Element Cards Separately
    header_comments = [
        "* IoTrace SPICE Netlist | Scale: 1 unit = 20px (0 = GND)",
        "*----------------------------------------------------------------------",
        "* COMPONENT PLACEMENT & ACTIVE PIN COORDINATES:",
    ]

    spice_cards: List[str] = []
    subckt_blocks: List[str] = []
    used_models = set()
    counters = {"R": 1, "D": 1, "S": 1, "X": 1}
    comp_designators: Dict[str, str] = {}

    for comp in payload.components:
        cid = comp.catalogId
        gx_comp = round(comp.x / GRID_SIZE)
        gy_comp = round(comp.y / GRID_SIZE)

        if cid in RESISTOR_VALUES:
            des = f"R{counters['R']}"
            counters["R"] += 1
            comp_designators[comp.id] = des
            n1 = get_pin_node(comp.id, "r_p1")
            n2 = get_pin_node(comp.id, "r_p2")
            header_comments.append(
                f"* {des:<3} : {comp.customName} @ Grid({gx_comp},{gy_comp})"
            )
            spice_cards.append(f"{des} {n1} {n2} {RESISTOR_VALUES[cid]}")

        elif cid in LED_MODELS:
            des = f"D{counters['D']}"
            counters["D"] += 1
            comp_designators[comp.id] = des
            n_a = get_pin_node(comp.id, "anode")
            n_c = get_pin_node(comp.id, "cathode")
            model = LED_MODELS[cid]
            used_models.add(model)
            header_comments.append(
                f"* {des:<3} : {comp.customName} @ Grid({gx_comp},{gy_comp})"
            )
            spice_cards.append(f"{des} {n_a} {n_c} {model}")

        elif cid == "pushbutton_tactile":
            des = f"S{counters['S']}"
            counters["S"] += 1
            comp_designators[comp.id] = des
            n1a = get_pin_node(comp.id, "pb_1a")
            n2a = get_pin_node(comp.id, "pb_2a")
            n1b = get_pin_node(comp.id, "pb_1b")
            n2b = get_pin_node(comp.id, "pb_2b")
            used_models.add("SW_TACTILE")
            header_comments.append(
                f"* {des:<3} : {comp.customName} @ Grid({gx_comp},{gy_comp})"
            )
            spice_cards.append(f"{des} {n1a} {n2a} {n1b} {n2b} SW_TACTILE")

        else:
            des = f"X{counters['X']}"
            counters["X"] += 1
            comp_designators[comp.id] = des
            active_pins = [
                p for p in comp.pins if f"{comp.id}:{p.id}" in wired_pin_keys
            ]

            if not active_pins:
                header_comments.append(
                    f"* {des:<3} : {comp.customName} @ Grid({gx_comp},{gy_comp}) [Unwired]"
                )
                continue

            subckt_name = f"{_sanitize_spice_name(cid)}_{des}"
            pin_nodes = [str(get_pin_node(comp.id, p.id)) for p in active_pins]
            pin_summary = ", ".join(
                f"{p.label}({p.gridX},{p.gridY})" for p in active_pins
            )

            header_comments.append(
                f"* {des:<3} : {comp.customName} @ Grid({gx_comp},{gy_comp}) | Pins: {pin_summary}"
            )
            spice_cards.append(f"{des} {' '.join(pin_nodes)} {subckt_name}")

            port_names = []
            stub_lines = []
            for idx, p in enumerate(active_pins):
                clean_lbl = _sanitize_spice_name(p.label)
                if clean_lbl[0].isdigit():
                    clean_lbl = f"P_{clean_lbl}"
                port = (
                    f"{clean_lbl}_{idx + 1}"
                    if port_names.count(clean_lbl)
                    else clean_lbl
                )
                port_names.append(port)
                stub_lines.append(f"R_STUB{idx + 1} {port} 0 1G")

            subckt_blocks.append(
                "\n".join(
                    [f".SUBCKT {subckt_name} {' '.join(port_names)}", *stub_lines, ".ENDS"]
                )
            )

    # 6. Append Wire Interconnect Comments to Top Header & Build CSV Rows
    header_comments.append("*")
    header_comments.append("* WIRE INTERCONNECTS (GRID COORDINATES):")

    csv_rows = []
    for idx, w in enumerate(payload.wires):
        f_obj = w.get("from", {})
        t_obj = w.get("to", {})
        f_comp_id = f_obj.get("compId", "")
        f_pin_id = f_obj.get("pinId", "")
        t_comp_id = t_obj.get("compId", "")
        t_pin_id = t_obj.get("pinId", "")

        f_pin = pin_lookup.get(f"{f_comp_id}:{f_pin_id}")
        t_pin = pin_lookup.get(f"{t_comp_id}:{t_pin_id}")
        f_comp = comp_lookup.get(f_comp_id)
        t_comp = comp_lookup.get(t_comp_id)
        node_num = get_pin_node(f_comp_id, f_pin_id)

        f_des = comp_designators.get(f_comp_id, "X?")
        t_des = comp_designators.get(t_comp_id, "X?")
        f_grid = f"({f_pin.gridX},{f_pin.gridY})" if f_pin else "(0,0)"
        t_grid = f"({t_pin.gridX},{t_pin.gridY})" if t_pin else "(0,0)"

        header_comments.append(
            f"* Net {node_num:<6} : {f_des}.{f_pin.label if f_pin else '?'} {f_grid} <--> "
            f"{t_des}.{t_pin.label if t_pin else '?'} {t_grid}"
        )

        csv_rows.append(
            {
                "trace": idx + 1,
                "spiceNode": node_num,
                "fromDesignator": f_des,
                "fromComponent": f_comp.customName if f_comp else "Unknown",
                "fromPin": f_pin.name if f_pin else "?",
                "fromGridX": f_pin.gridX if f_pin else 0,
                "fromGridY": f_pin.gridY if f_pin else 0,
                "toDesignator": t_des,
                "toComponent": t_comp.customName if t_comp else "Unknown",
                "toPin": t_pin.name if t_pin else "?",
                "toGridX": t_pin.gridX if t_pin else 0,
                "toGridY": t_pin.gridY if t_pin else 0,
                "wireColor": w.get("color", "red"),
            }
        )

    header_comments.append(
        "*----------------------------------------------------------------------"
    )

    # 7. Combine Top Comments + Pure SPICE Body (.MODEL, .SUBCKT, .END)
    spice_body = list(spice_cards)
    for m in sorted(used_models):
        if m.startswith("D_LED"):
            spice_body.append(f".MODEL {m} D(IS=1e-18 N=1.8 RS=5)")
        elif m == "SW_TACTILE":
            spice_body.append(".MODEL SW_TACTILE SW(RON=0.05 ROFF=1e9 VT=2.5 VH=0.1)")
    spice_body.extend(subckt_blocks)
    spice_body.append(".END")

    full_netlist = "\n".join([*header_comments, *spice_body])

    return {
        "spice_netlist": full_netlist,
        "csv_rows": csv_rows,
        "total_nodes": len([n for n in used_nodes if n < 101 or n == 0]),
        "total_traces": len(csv_rows),
    }
