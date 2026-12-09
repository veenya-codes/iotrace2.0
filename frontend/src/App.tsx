import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Cpu,
  Plus,
  Zap,
  Undo2,
  Redo2,
  Copy,
  ClipboardPaste,
  RotateCw,
  Trash2,
  RefreshCw,
  ListChecks,
  Sun,
  Moon,
  Camera,
  ZoomIn,
  ZoomOut,
  Crosshair,
  GitCommit,
  X,
  Download,
  Search,
  FileCode2,
  FileSpreadsheet,
  Check,
} from 'lucide-react';
import { CATALOG, WIRE_PALETTE, getWireHex } from './data/catalog';
import {
  GRID_SIZE,
  type Point,
  type CanvasComponent,
  type WireConnection,
  type SpiceCsvRow,
  snap,
  toGridCoord,
  calculateManhattanSegment,
  pointsToSmoothPath,
  getPinAbsoluteCoords,
  getWireRenderPoints,
  getConnectedPinSetForComponent,
  buildSpiceCompilePayload,
  exportDiagramToPNG,
  exportNetlistTablePNG,
  exportNetlistCSV,
  downloadSpiceFile,
} from './utils/routing';

const STORAGE_KEY = 'iotrace_circuit_autosave_v5';
const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000';

interface AutoConnectQueueItem {
  fromCompId: string;
  fromPinId: string;
  toCompId: string;
  toPinId: string;
  color: string;
  label: string;
}

interface WiringSession {
  fromComp: string;
  fromPin: string;
  waypoints: Point[];
  forcedAxis: 'H' | 'V' | null;
  currentCandidate: Point | null;
  currentAxis?: 'H' | 'V';
}
export default function App() {
  // Viewport & Canvas state
  const [pan, setPan] = useState<Point>({ x: 60, y: 60 });
  const [zoom, setZoom] = useState<number>(1.0);
  const [printMode, setPrintMode] = useState<boolean>(false);
  const [activeWireColor, setActiveWireColor] = useState<string>('red');
  const [hoverGridCoord, setHoverGridCoord] = useState<{ gx: number; gy: number }>({
    gx: 0,
    gy: 0,
  });
  const [bannerText, setBannerText] = useState<string>(
    'Strict 20px Graph Grid active. Click "Generate SPICE" in Netlist to compile.'
  );

  // Circuit Data & History
  const [components, setComponents] = useState<CanvasComponent[]>([]);
  const [wires, setWires] = useState<WireConnection[]>([]);
  const [past, setPast] = useState<string[]>([]);
  const [future, setFuture] = useState<string[]>([]);

  // Selection & Interaction State
  const [selectedCompIds, setSelectedCompIds] = useState<string[]>([]);
  const [selectedWireId, setSelectedWireId] = useState<string | null>(null);
  const [wiring, setWiring] = useState<WiringSession | null>(null);
  const [marquee, setMarquee] = useState<{
    x: number;
    y: number;
    w: number;
    h: number;
  } | null>(null);

  // Modals & Drawers
  const [isPartModalOpen, setIsPartModalOpen] = useState<boolean>(false);
  const [partSearch, setPartSearch] = useState<string>('');
  const [partCategory, setPartCategory] = useState<string>('all');
  const [isNetlistOpen, setIsNetlistOpen] = useState<boolean>(false);

  // SPICE Netlist Modal State
  const [isSpiceModalOpen, setIsSpiceModalOpen] = useState<boolean>(false);
  const [spiceNetlistText, setSpiceNetlistText] = useState<string>('');
  const [spiceCsvRows, setSpiceCsvRows] = useState<SpiceCsvRow[]>([]);
  const [spiceStats, setSpiceStats] = useState<{ nodes: number; traces: number }>({
    nodes: 0,
    traces: 0,
  });
  const [spiceCopied, setSpiceCopied] = useState<boolean>(false);
  const [isCompilingSpice, setIsCompilingSpice] = useState<boolean>(false);

  // Auto-Connect Modal State
  const [isAutoConnectOpen, setIsAutoConnectOpen] = useState<boolean>(false);
  const [acFromComp, setAcFromComp] = useState<string>('');
  const [acFromPin, setAcFromPin] = useState<string>('');
  const [acToComp, setAcToComp] = useState<string>('');
  const [acToPin, setAcToPin] = useState<string>('');
  const [acColor, setAcColor] = useState<string>('red');
  const [acQueue, setAcQueue] = useState<AutoConnectQueueItem[]>([]);

  // Refs for smooth mouse dragging without stale closures
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const clipboardRef = useRef<any>(null);
  const lastMouseWorldRef = useRef<Point>({ x: 200, y: 200 });
  const interactionRef = useRef<{
    isPanning: boolean;
    panStart: Point;
    isMarquee: boolean;
    marqueeStart: Point;
    isDraggingGroup: boolean;
    dragStartMouse: Point;
    dragInitialSnap: string | null;
    dragCompStarts: { id: string; startX: number; startY: number }[];
    dragWireStarts: { id: string; points: Point[] | null }[];
    dragHandle: { wireId: string; index: number; initialSnap: string } | null;
  }>({
    isPanning: false,
    panStart: { x: 0, y: 0 },
    isMarquee: false,
    marqueeStart: { x: 0, y: 0 },
    isDraggingGroup: false,
    dragStartMouse: { x: 0, y: 0 },
    dragInitialSnap: null,
    dragCompStarts: [],
    dragWireStarts: [],
    dragHandle: null,
  });

  // Sync circuit state with Python FastAPI backend & LocalStorage
  const syncCircuit = useCallback(
    async (comps: CanvasComponent[], wrs: WireConnection[]) => {
      try {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({ components: comps, wires: wrs })
        );
      } catch (e) {
        console.warn('LocalStorage save failed:', e);
      }

      try {
        await fetch(`${API_BASE_URL}/api/sync-circuit`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ components: comps, wires: wrs }),
        });
      } catch {
        // Backend offline fallback
      }
    },
    []
  );

  // Compile Strict SPICE Netlist & CSV Rows via Python FastAPI Engine
  const handleGenerateSpiceNetlist = useCallback(
    async (openModal = true) => {
      if (components.length === 0) {
        setBannerText('Add components to the grid before generating a SPICE netlist.');
        return null;
      }

      setIsCompilingSpice(true);
      try {
        const payload = buildSpiceCompilePayload(components, wires);
        const res = await fetch(`${API_BASE_URL}/api/generate-spice`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        setSpiceNetlistText(data.spice_netlist || '');
        setSpiceCsvRows(data.csv_rows || []);
        setSpiceStats({
          nodes: data.total_nodes || 0,
          traces: data.total_traces || 0,
        });
        if (openModal) {
          setIsSpiceModalOpen(true);
        }
        setBannerText(
          `Compiled SPICE netlist: ${data.total_nodes || 0} electrical nodes, ${
            data.total_traces || 0
          } traces.`
        );
        return data;
      } catch (err) {
        console.error('SPICE compilation failed:', err);
        setBannerText(
          'Python SPICE Engine offline — start uvicorn on port 8000 to compile SPICE netlists.'
        );
        return null;
      } finally {
        setIsCompilingSpice(false);
      }
    },
    [components, wires]
  );

  const getSnapshot = useCallback(
    (c = components, w = wires) =>
      JSON.stringify({ components: c, wires: w }),
    [components, wires]
  );

  const pushHistory = useCallback(
    (c = components, w = wires) => {
      const snapStr = JSON.stringify({ components: c, wires: w });
      setPast((prev) => {
        if (prev.length > 0 && prev[prev.length - 1] === snapStr) return prev;
        return [...prev.slice(-99), snapStr];
      });
      setFuture([]);
    },
    [components, wires]
  );

  const screenToWorld = useCallback(
    (clientX: number, clientY: number): Point => {
      const rect = viewportRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      return {
        x: (clientX - rect.left - pan.x) / zoom,
        y: (clientY - rect.top - pan.y) / zoom,
      };
    },
    [pan, zoom]
  );

  // Toggle light/print mode class on body
  useEffect(() => {
    document.body.classList.toggle('print-mode', printMode);
  }, [printMode]);

  // Initial Load from LocalStorage or Default 20px-Aligned Demo Circuit
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (
          parsed &&
          Array.isArray(parsed.components) &&
          parsed.components.length > 0
        ) {
          setComponents(parsed.components);
          setWires(parsed.wires || []);
          return;
        }
      }
    } catch (e) {
      console.warn('Failed to parse saved circuit:', e);
    }

    // Default Demo Circuit snapped strictly to 20px grid lines
    const wemosId = 'comp_demo_wemos';
    const bpId = 'comp_demo_bp';
    const stepperId = 'comp_demo_step';
    const kpId = 'comp_demo_kp';

    const initialComps: CanvasComponent[] = [
      {
        id: wemosId,
        catalogId: 'wemos_d1_mini',
        customName: 'Wemos D1 Mini (ESP8266)',
        x: 60,
        y: 220,
        rotation: 0,
      },
      {
        id: bpId,
        catalogId: 'stm32_bluepill',
        customName: 'STM32 Blue Pill',
        x: 320,
        y: 60,
        rotation: 0,
      },
      {
        id: stepperId,
        catalogId: 'stepper_28byj48',
        customName: '28BYJ-48 Stepper Motor',
        x: 560,
        y: 80,
        rotation: 0,
      },
      {
        id: kpId,
        catalogId: 'matrix_keypad_4x4',
        customName: '4x4 Matrix Keypad',
        x: 560,
        y: 420,
        rotation: 0,
      },
    ];

    const pWemosD3 = getPinAbsoluteCoords(wemosId, 'wm_r_4', initialComps);
    const pBlueB0 = getPinAbsoluteCoords(bpId, 'bp_l_12', initialComps);

    const initialWires: WireConnection[] =
      pWemosD3 && pBlueB0
        ? [
            {
              id: 'w1',
              from: { compId: wemosId, pinId: 'wm_r_4' },
              to: { compId: bpId, pinId: 'bp_l_12' },
              color: 'orange',
              manualWaypoints: [
                { x: pWemosD3.x, y: pWemosD3.y },
                { x: 260, y: pWemosD3.y },
                { x: 260, y: pBlueB0.y },
                { x: pBlueB0.x, y: pBlueB0.y },
              ],
            },
          ]
        : [];

    setComponents(initialComps);
    setWires(initialWires);
    syncCircuit(initialComps, initialWires);
  }, [syncCircuit]);

  // Undo & Redo
  const undo = useCallback(() => {
    if (past.length === 0) return;
    const current = getSnapshot();
    const prevStr = past[past.length - 1];
    const parsed = JSON.parse(prevStr);
    setPast((p) => p.slice(0, -1));
    setFuture((f) => [...f, current]);
    setComponents(parsed.components || []);
    setWires(parsed.wires || []);
    setSelectedCompIds([]);
    setSelectedWireId(null);
    syncCircuit(parsed.components || [], parsed.wires || []);
    setBannerText(`Undo applied. (${past.length - 1} steps remaining)`);
  }, [past, getSnapshot, syncCircuit]);

  const redo = useCallback(() => {
    if (future.length === 0) return;
    const current = getSnapshot();
    const nextStr = future[future.length - 1];
    const parsed = JSON.parse(nextStr);
    setFuture((f) => f.slice(0, -1));
    setPast((p) => [...p, current]);
    setComponents(parsed.components || []);
    setWires(parsed.wires || []);
    setSelectedCompIds([]);
    setSelectedWireId(null);
    syncCircuit(parsed.components || [], parsed.wires || []);
    setBannerText(`Redo applied. (${future.length - 1} steps ahead)`);
  }, [future, getSnapshot, syncCircuit]);

  // Spawn Component strictly on 20px grid lines
  const spawnComponent = (catalogId: string) => {
    const cat = CATALOG.find((c) => c.id === catalogId);
    if (!cat) return;

    pushHistory();
    const rect = viewportRef.current?.getBoundingClientRect();
    const center = screenToWorld(
      (rect?.width || 800) / 2,
      (rect?.height || 600) / 2
    );

    const newComp: CanvasComponent = {
      id: 'comp_' + Math.random().toString(36).substring(2, 9),
      catalogId,
      customName: cat.name,
      x: snap(center.x - cat.width / 2, GRID_SIZE),
      y: snap(center.y - cat.height / 2, GRID_SIZE),
      rotation: 0,
    };

    const nextComps = [...components, newComp];
    setComponents(nextComps);
    setSelectedCompIds([newComp.id]);
    setSelectedWireId(null);
    setIsPartModalOpen(false);
    setPartSearch('');
    syncCircuit(nextComps, wires);
  };

  // Rotate Selected
  const rotateSelectedComponent = useCallback(() => {
    if (selectedCompIds.length === 0) return;
    pushHistory();
    const nextComps = components.map((c) =>
      selectedCompIds.includes(c.id)
        ? { ...c, rotation: ((c.rotation || 0) + 90) % 360 }
        : c
    );
    setComponents(nextComps);
    syncCircuit(nextComps, wires);
  }, [selectedCompIds, components, wires, pushHistory, syncCircuit]);

  // Delete Selected
  const deleteSelected = useCallback(() => {
    if (selectedCompIds.length > 0) {
      pushHistory();
      const nextWires = wires.filter(
        (w) =>
          !selectedCompIds.includes(w.from.compId) &&
          !selectedCompIds.includes(w.to.compId)
      );
      const nextComps = components.filter(
        (c) => !selectedCompIds.includes(c.id)
      );
      setComponents(nextComps);
      setWires(nextWires);
      setSelectedCompIds([]);
      setSelectedWireId(null);
      syncCircuit(nextComps, nextWires);
      setBannerText('Deleted selected component(s).');
      return;
    }

    if (selectedWireId) {
      pushHistory();
      const nextWires = wires.filter((w) => w.id !== selectedWireId);
      setWires(nextWires);
      setSelectedWireId(null);
      syncCircuit(components, nextWires);
    }
  }, [
    selectedCompIds,
    selectedWireId,
    components,
    wires,
    pushHistory,
    syncCircuit,
  ]);

  // Copy & Paste
  const copySelectedComponent = useCallback(() => {
    if (selectedCompIds.length === 0) {
      setBannerText('Select one or more components first to copy.');
      return;
    }
    const compsToCopy = components.filter((c) =>
      selectedCompIds.includes(c.id)
    );
    if (compsToCopy.length === 0) return;

    const minX = Math.min(...compsToCopy.map((c) => c.x));
    const minY = Math.min(...compsToCopy.map((c) => c.y));

    clipboardRef.current = {
      components: compsToCopy.map((c) => ({
        catalogId: c.catalogId,
        customName: c.customName,
        relX: c.x - minX,
        relY: c.y - minY,
        rotation: c.rotation || 0,
      })),
      internalWires: wires
        .filter(
          (w) =>
            selectedCompIds.includes(w.from.compId) &&
            selectedCompIds.includes(w.to.compId)
        )
        .map((w) => ({
          fromCompIndex: compsToCopy.findIndex((c) => c.id === w.from.compId),
          fromPinId: w.from.pinId,
          toCompIndex: compsToCopy.findIndex((c) => c.id === w.to.compId),
          toPinId: w.to.pinId,
          color: w.color,
          manualWaypoints: w.manualWaypoints
            ? w.manualWaypoints.map((pt) => ({
                relX: pt.x - minX,
                relY: pt.y - minY,
              }))
            : null,
        })),
      originX: minX + 40,
      originY: minY + 40,
    };

    setBannerText(
      `Copied ${compsToCopy.length} component(s) to clipboard! (Ctrl+V to paste)`
    );
  }, [selectedCompIds, components, wires]);

  const pasteComponent = useCallback(() => {
    const clip = clipboardRef.current;
    if (!clip || !clip.components || clip.components.length === 0) {
      setBannerText(
        'Clipboard is empty. Select component(s) and press Ctrl+C first.'
      );
      return;
    }

    pushHistory();
    const mouse = lastMouseWorldRef.current;
    const originX =
      mouse && mouse.x > 0 && mouse.y > 0
        ? snap(mouse.x, GRID_SIZE)
        : snap(clip.originX, GRID_SIZE);
    const originY =
      mouse && mouse.x > 0 && mouse.y > 0
        ? snap(mouse.y, GRID_SIZE)
        : snap(clip.originY, GRID_SIZE);

    const newCompIds: string[] = [];
    const idMap: Record<number, string> = {};
    const addedComps: CanvasComponent[] = [];

    clip.components.forEach((item: any, idx: number) => {
      const newId = 'comp_' + Math.random().toString(36).substring(2, 9);
      idMap[idx] = newId;
      newCompIds.push(newId);
      addedComps.push({
        id: newId,
        catalogId: item.catalogId,
        customName: item.customName,
        x: originX + item.relX,
        y: originY + item.relY,
        rotation: item.rotation || 0,
      });
    });

    const addedWires: WireConnection[] = [];
    if (clip.internalWires) {
      clip.internalWires.forEach((wire: any) => {
        const newFromId = idMap[wire.fromCompIndex];
        const newToId = idMap[wire.toCompIndex];
        if (newFromId && newToId) {
          addedWires.push({
            id: 'wire_' + Math.random().toString(36).substring(2, 9),
            from: { compId: newFromId, pinId: wire.fromPinId },
            to: { compId: newToId, pinId: wire.toPinId },
            color: wire.color,
            manualWaypoints: wire.manualWaypoints
              ? wire.manualWaypoints.map((pt: any) => ({
                  x: originX + pt.relX,
                  y: originY + pt.relY,
                }))
              : null,
          });
        }
      });
    }

    clip.originX += 40;
    clip.originY += 40;

    const nextComps = [...components, ...addedComps];
    const nextWires = [...wires, ...addedWires];
    setComponents(nextComps);
    setWires(nextWires);
    setSelectedCompIds(newCompIds);
    setSelectedWireId(null);
    syncCircuit(nextComps, nextWires);
    setBannerText(
      `Pasted ${newCompIds.length} component(s) onto 20px grid.`
    );
  }, [components, wires, pushHistory, syncCircuit]);

  // Pin Click -> Start or Finish Wire
  const handlePinClick = (
    compId: string,
    pinId: string,
    e: React.MouseEvent
  ) => {
    e.stopPropagation();
    const coords = getPinAbsoluteCoords(compId, pinId, components);
    if (!coords) return;

    if (!wiring) {
      setWiring({
        fromComp: compId,
        fromPin: pinId,
        waypoints: [{ x: coords.x, y: coords.y }],
        forcedAxis: null,
        currentCandidate: null,
      });
      setBannerText(
        `Wiring from: ${coords.compName} [${coords.name}] at Grid(${coords.gridX}, ${coords.gridY}). Click grid to turn 90°.`
      );
      return;
    }

    if (wiring.fromComp === compId && wiring.fromPin === pinId) {
      setWiring(null);
      setBannerText(
        'Click pin to wire. Multiple wires per pin allowed. Click grid to turn 90°.'
      );
      return;
    }

    pushHistory();
    const pts = [...wiring.waypoints];
    const lastPt = pts[pts.length - 1];
    const targetPt = { x: coords.x, y: coords.y };

    if (wiring.forcedAxis === 'H') {
      pts.push({ x: targetPt.x, y: lastPt.y });
    } else if (wiring.forcedAxis === 'V') {
      pts.push({ x: lastPt.x, y: targetPt.y });
    } else {
      const dx = Math.abs(targetPt.x - lastPt.x);
      const dy = Math.abs(targetPt.y - lastPt.y);
      pts.push(
        dx >= dy
          ? { x: targetPt.x, y: lastPt.y }
          : { x: lastPt.x, y: targetPt.y }
      );
    }
    pts.push(targetPt);

    const newWire: WireConnection = {
      id: 'wire_' + Date.now(),
      from: { compId: wiring.fromComp, pinId: wiring.fromPin },
      to: { compId, pinId },
      color: activeWireColor,
      manualWaypoints: pts,
    };

    const nextWires = [...wires, newWire];
    setWires(nextWires);
    setWiring(null);
    setSelectedCompIds([]);
    setSelectedWireId(newWire.id);
    syncCircuit(components, nextWires);
    setBannerText(
      `Wire connected to ${coords.compName} [${coords.label}] at Grid(${coords.gridX}, ${coords.gridY})!`
    );
  };

  // Auto-Connect Modal Handlers
  const openAutoConnectModal = () => {
    if (components.length < 1) {
      alert('Please add at least one component to the canvas first.');
      return;
    }
    const first = components[0];
    const second = components[1] || components[0];
    const firstCat = CATALOG.find((c) => c.id === first.catalogId);
    const secondCat = CATALOG.find((c) => c.id === second.catalogId);

    setAcFromComp(first.id);
    setAcFromPin(firstCat?.pins[0]?.id || '');
    setAcToComp(second.id);
    setAcToPin(secondCat?.pins[0]?.id || '');
    setAcColor(activeWireColor);
    setAcQueue([]);
    setIsAutoConnectOpen(true);
  };

  const handleAddToAcQueue = useCallback((): AutoConnectQueueItem | null => {
    if (!acFromComp || !acFromPin || !acToComp || !acToPin) {
      alert('Please select valid components and pins.');
      return null;
    }
    if (acFromComp === acToComp && acFromPin === acToPin) {
      alert('Cannot connect a pin to itself.');
      return null;
    }

    const fromMeta = getPinAbsoluteCoords(acFromComp, acFromPin, components);
    const toMeta = getPinAbsoluteCoords(acToComp, acToPin, components);
    const item: AutoConnectQueueItem = {
      fromCompId: acFromComp,
      fromPinId: acFromPin,
      toCompId: acToComp,
      toPinId: acToPin,
      color: acColor,
      label: `${fromMeta?.compName || 'Source'} [${
        fromMeta?.label || acFromPin
      }] (${fromMeta?.gridX ?? 0},${fromMeta?.gridY ?? 0}) ➔ ${
        toMeta?.compName || 'Dest'
      } [${toMeta?.label || acToPin}] (${toMeta?.gridX ?? 0},${
        toMeta?.gridY ?? 0
      })`,
    };
    setAcQueue((q) => [...q, item]);
    return item;
  }, [acFromComp, acFromPin, acToComp, acToPin, acColor, components]);

  const executeAutoConnectAll = useCallback(() => {
    let itemsToRoute = [...acQueue];
    if (itemsToRoute.length === 0) {
      const single = handleAddToAcQueue();
      if (single) itemsToRoute = [single];
    }
    if (itemsToRoute.length === 0) return;

    pushHistory();
    const newWires: WireConnection[] = [];

    itemsToRoute.forEach((item, idx) => {
      const fromCoord = getPinAbsoluteCoords(
        item.fromCompId,
        item.fromPinId,
        components
      );
      const toCoord = getPinAbsoluteCoords(
        item.toCompId,
        item.toPinId,
        components
      );
      const fromComp = components.find((c) => c.id === item.fromCompId);
      const toComp = components.find((c) => c.id === item.toCompId);
      const fromCat = CATALOG.find((c) => c.id === fromComp?.catalogId);
      const toCat = CATALOG.find((c) => c.id === toComp?.catalogId);

      if (!fromCoord || !toCoord || !fromComp || !toComp || !fromCat || !toCat)
        return;

      const outPad = 40 + idx * GRID_SIZE;
      const escapeX1 =
        fromCoord.x >= fromComp.x + fromCat.width / 2
          ? fromComp.x + fromCat.width + outPad
          : fromComp.x - outPad;
      const escapeX2 =
        toCoord.x >= toComp.x + toCat.width / 2
          ? toComp.x + toCat.width + outPad
          : toComp.x - outPad;
      const midY = snap((fromCoord.y + toCoord.y) / 2 + idx * GRID_SIZE, GRID_SIZE);

      newWires.push({
        id: 'wire_' + Date.now() + '_' + idx,
        from: { compId: item.fromCompId, pinId: item.fromPinId },
        to: { compId: item.toCompId, pinId: item.toPinId },
        color: item.color,
        manualWaypoints: [
          { x: fromCoord.x, y: fromCoord.y },
          { x: snap(escapeX1, GRID_SIZE), y: fromCoord.y },
          { x: snap(escapeX1, GRID_SIZE), y: midY },
          { x: snap(escapeX2, GRID_SIZE), y: midY },
          { x: snap(escapeX2, GRID_SIZE), y: toCoord.y },
          { x: toCoord.x, y: toCoord.y },
        ],
      });
    });

    const nextWires = [...wires, ...newWires];
    setWires(nextWires);
    setAcQueue([]);
    setIsAutoConnectOpen(false);
    syncCircuit(components, nextWires);
    setBannerText(
      `Routed ${newWires.length} connection(s) along 20px grid lines!`
    );
  }, [
    acQueue,
    handleAddToAcQueue,
    components,
    wires,
    pushHistory,
    syncCircuit,
  ]);

  // Global Mouse Move & Mouse Up Handlers
  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      const mouse = screenToWorld(e.clientX, e.clientY);
      lastMouseWorldRef.current = mouse;
      setHoverGridCoord({
        gx: toGridCoord(mouse.x),
        gy: toGridCoord(mouse.y),
      });

      const inter = interactionRef.current;

      if (inter.isMarquee) {
        const x1 = Math.min(inter.marqueeStart.x, mouse.x);
        const y1 = Math.min(inter.marqueeStart.y, mouse.y);
        const w = Math.abs(mouse.x - inter.marqueeStart.x);
        const h = Math.abs(mouse.y - inter.marqueeStart.y);
        setMarquee({ x: x1, y: y1, w, h });

        const newlySelected = components
          .filter((c) => {
            const cat = CATALOG.find((item) => item.id === c.catalogId);
            const cW = cat ? cat.width : 100;
            const cH = cat ? cat.height : 100;
            return c.x < x1 + w && c.x + cW > x1 && c.y < y1 + h && c.y + cH > y1;
          })
          .map((c) => c.id);
        setSelectedCompIds(newlySelected);
        return;
      }

      if (inter.isPanning) {
        setPan({ x: e.clientX - inter.panStart.x, y: e.clientY - inter.panStart.y });
        return;
      }

      if (inter.dragHandle) {
        const { wireId, index } = inter.dragHandle;
        setWires((prev) =>
          prev.map((w) => {
            if (w.id !== wireId || !w.manualWaypoints) return w;
            const copy = w.manualWaypoints.map((pt, i) =>
              i === index
                ? { x: snap(mouse.x, GRID_SIZE), y: snap(mouse.y, GRID_SIZE) }
                : pt
            );
            return { ...w, manualWaypoints: copy };
          })
        );
        return;
      }

      if (inter.isDraggingGroup) {
        const dx = snap(mouse.x - inter.dragStartMouse.x, GRID_SIZE);
        const dy = snap(mouse.y - inter.dragStartMouse.y, GRID_SIZE);

        setComponents((prev) =>
          prev.map((c) => {
            const start = inter.dragCompStarts.find((s) => s.id === c.id);
            return start
              ? {
                  ...c,
                  x: snap(start.startX + dx, GRID_SIZE),
                  y: snap(start.startY + dy, GRID_SIZE),
                }
              : c;
          })
        );

        if (inter.dragWireStarts.length > 0) {
          setWires((prev) =>
            prev.map((w) => {
              const wStart = inter.dragWireStarts.find((s) => s.id === w.id);
              if (wStart && wStart.points) {
                return {
                  ...w,
                  manualWaypoints: wStart.points.map((pt) => ({
                    x: snap(pt.x + dx, GRID_SIZE),
                    y: snap(pt.y + dy, GRID_SIZE),
                  })),
                };
              }
              return w;
            })
          );
        }
        return;
      }

      if (wiring) {
        const lastPt = wiring.waypoints[wiring.waypoints.length - 1];
        const { point, axis } = calculateManhattanSegment(
          lastPt,
          mouse,
          wiring.forcedAxis
        );
        setWiring((prev) =>
          prev ? { ...prev, currentCandidate: point, currentAxis: axis } : null
        );
      }
    };

    const onMouseUp = () => {
      const inter = interactionRef.current;

      if (inter.isMarquee) {
        inter.isMarquee = false;
        setMarquee(null);
      }
      if (inter.isPanning) {
        inter.isPanning = false;
      }
      if (inter.isDraggingGroup) {
        const snapNow = getSnapshot();
        if (inter.dragInitialSnap && snapNow !== inter.dragInitialSnap) {
          setPast((p) => [...p.slice(-99), inter.dragInitialSnap!]);
          setFuture([]);
          syncCircuit(components, wires);
        }
        inter.isDraggingGroup = false;
        inter.dragInitialSnap = null;
      }
      if (inter.dragHandle) {
        const snapNow = getSnapshot();
        if (snapNow !== inter.dragHandle.initialSnap) {
          setPast((p) => [...p.slice(-99), inter.dragHandle!.initialSnap]);
          setFuture([]);
          syncCircuit(components, wires);
        }
        inter.dragHandle = null;
      }
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, [components, wires, wiring, screenToWorld, getSnapshot, syncCircuit]);

  // Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
        if (e.key === 'Enter' && isAutoConnectOpen) {
          e.preventDefault();
          executeAutoConnectAll();
        }
        return;
      }

      if (e.key === 'Enter' && isAutoConnectOpen) {
        e.preventDefault();
        executeAutoConnectAll();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setSelectedCompIds(components.map((c) => c.id));
        setBannerText(`Selected all ${components.length} components.`);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        copySelectedComponent();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        pasteComponent();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        e.shiftKey ? redo() : undo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
        return;
      }
      if (e.key === 'Backspace' && wiring) {
        if (wiring.waypoints.length > 1) {
          setWiring((prev) =>
            prev
              ? {
                  ...prev,
                  waypoints: prev.waypoints.slice(0, -1),
                  forcedAxis: prev.forcedAxis === 'H' ? 'V' : 'H',
                }
              : null
          );
          setBannerText('Removed last waypoint.');
        }
        return;
      }
      if (e.key === 'r' || e.key === 'R') rotateSelectedComponent();
      if (e.key === 'Delete' || e.key === 'Backspace') deleteSelected();
      if (e.key === 'Escape') {
        setWiring(null);
        setSelectedCompIds([]);
        setSelectedWireId(null);
        setIsPartModalOpen(false);
        setIsAutoConnectOpen(false);
        setIsSpiceModalOpen(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    components,
    wiring,
    isAutoConnectOpen,
    copySelectedComponent,
    pasteComponent,
    undo,
    redo,
    rotateSelectedComponent,
    deleteSelected,
    executeAutoConnectAll,
  ]);
  // Pin multi-wire counts
  const pinWireCounts: Record<string, number> = {};
  wires.forEach((w) => {
    const k1 = `${w.from.compId}:${w.from.pinId}`;
    const k2 = `${w.to.compId}:${w.to.pinId}`;
    pinWireCounts[k1] = (pinWireCounts[k1] || 0) + 1;
    pinWireCounts[k2] = (pinWireCounts[k2] || 0) + 1;
  });

  // Filtered Catalog for Modal
  const filteredCatalog = CATALOG.filter((item) => {
    const matchesCat = partCategory === 'all' || item.category === partCategory;
    const q = partSearch.trim().toLowerCase();
    const matchesQuery =
      !q ||
      item.name.toLowerCase().includes(q) ||
      item.partNumber.toLowerCase().includes(q) ||
      item.desc.toLowerCase().includes(q);
    return matchesCat && matchesQuery;
  });

  const selectedWireObj = wires.find((w) => w.id === selectedWireId) || null;
  const axisTicks = Array.from({ length: 81 }, (_, i) => i);

  return (
    <div className="h-screen w-screen overflow-hidden select-none flex flex-col bg-workbench-bg text-slate-300 font-sans">
      {/* TOP WORKBENCH NAVBAR */}
      <header className="h-14 bg-workbench-panel/95 backdrop-blur-md border-b border-workbench-border flex items-center justify-between px-4 z-30 shadow-lg">
        {/* Brand Title */}
        <div className="flex items-center space-x-3">
          <div className="w-8 h-8 rounded-lg bg-blue-600/20 border border-blue-500/40 flex items-center justify-center text-blue-400">
            <Cpu className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <span
                id="brand-title"
                className="text-sm font-bold text-slate-100 tracking-wide font-mono"
              >
                IoTrace
              </span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-500/10 border border-blue-500/30 text-blue-400 font-semibold tracking-wider uppercase">
                IoT CAD
              </span>
            </div>
            <p className="text-[10px] text-slate-400">
              Circuit Interconnect &amp; SPICE Workbench
            </p>
          </div>
        </div>

        {/* Center Toolbar */}
        <div className="flex items-center space-x-2">
          <button
            onClick={() => setIsPartModalOpen(true)}
            className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-md text-xs font-semibold flex items-center space-x-1.5 shadow transition"
          >
            <Plus className="w-4 h-4" />
            <span>Add Component</span>
          </button>

          <button
            onClick={openAutoConnectModal}
            className="px-3 py-1.5 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-400 border border-emerald-500/40 rounded-md text-xs font-semibold flex items-center space-x-1.5 transition"
          >
            <Zap className="w-4 h-4" />
            <span>Auto-Connect</span>
          </button>

          <div className="h-6 w-px bg-workbench-border mx-1" />

          {/* Undo & Redo */}
          <div className="flex items-center space-x-1 bg-workbench-bg p-1 rounded-md border border-workbench-border">
            <button
              onClick={undo}
              disabled={past.length === 0}
              className="p-1 rounded hover:bg-workbench-border text-slate-300 disabled:opacity-30 disabled:cursor-not-allowed transition"
              title={`Undo (${past.length} steps) [Ctrl+Z]`}
            >
              <Undo2 className="w-4 h-4" />
            </button>
            <button
              onClick={redo}
              disabled={future.length === 0}
              className="p-1 rounded hover:bg-workbench-border text-slate-300 disabled:opacity-30 disabled:cursor-not-allowed transition"
              title={`Redo (${future.length} steps) [Ctrl+Y]`}
            >
              <Redo2 className="w-4 h-4" />
            </button>
          </div>

          <div className="h-6 w-px bg-workbench-border mx-1" />

          {/* Copy & Paste */}
          <div className="flex items-center space-x-1 bg-workbench-bg p-1 rounded-md border border-workbench-border">
            <button
              onClick={copySelectedComponent}
              className="p-1 rounded hover:bg-workbench-border text-slate-300 transition"
              title="Copy Selected (Ctrl+C)"
            >
              <Copy className="w-4 h-4" />
            </button>
            <button
              onClick={pasteComponent}
              className="p-1 rounded hover:bg-workbench-border text-slate-300 transition"
              title="Paste (Ctrl+V)"
            >
              <ClipboardPaste className="w-4 h-4" />
            </button>
          </div>
          <div className="h-6 w-px bg-workbench-border mx-1" />

          {/* Wire Color Picker */}
          <div className="flex items-center space-x-1.5 bg-workbench-bg px-2.5 py-1 rounded-md border border-workbench-border">
            <span className="text-[11px] text-slate-400 font-mono mr-1">
              Color:
            </span>
            <div className="flex items-center space-x-1.5">
              {WIRE_PALETTE.map((c) => {
                const displayHex =
                  c.id === 'theme_bw'
                    ? printMode
                      ? '#0f172a'
                      : '#ffffff'
                    : c.hex;
                return (
                  <button
                    key={c.id}
                    title={c.name}
                    style={{ backgroundColor: displayHex }}
                    onClick={() => {
                      setActiveWireColor(c.id);
                      if (selectedWireId) {
                        pushHistory();
                        const nextWires = wires.map((w) =>
                          w.id === selectedWireId ? { ...w, color: c.id } : w
                        );
                        setWires(nextWires);
                        syncCircuit(components, nextWires);
                      }
                    }}
                    className={`w-4 h-4 rounded-full border border-slate-500/50 transition transform hover:scale-125 ${
                      c.id === activeWireColor
                        ? 'ring-2 ring-blue-400 scale-110'
                        : ''
                    }`}
                  />
                );
              })}
            </div>
          </div>

          <div className="h-6 w-px bg-workbench-border mx-1" />

          {/* Rotate, Delete, Clear */}
          <button
            onClick={rotateSelectedComponent}
            className="p-1.5 rounded-md bg-workbench-bg hover:bg-workbench-border border border-workbench-border text-slate-300 transition"
            title="Rotate Selected 90° (R)"
          >
            <RotateCw className="w-4 h-4" />
          </button>
          <button
            onClick={deleteSelected}
            className="p-1.5 rounded-md bg-workbench-bg hover:bg-red-950/40 border border-workbench-border hover:border-red-500/40 text-slate-300 hover:text-red-400 transition"
            title="Delete Selected (Del)"
          >
            <Trash2 className="w-4 h-4" />
          </button>
          <button
            onClick={() => {
              if (
                confirm(
                  'Clear entire wiring workbench? This will remove all parts and traces.'
                )
              ) {
                pushHistory();
                setComponents([]);
                setWires([]);
                setSelectedCompIds([]);
                setSelectedWireId(null);
                syncCircuit([], []);
              }
            }}
            className="p-1.5 rounded-md bg-workbench-bg hover:bg-workbench-border border border-workbench-border text-slate-300 transition"
            title="Clear Canvas"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>

        {/* Right Actions */}
        <div className="flex items-center space-x-2">
          <button
            onClick={() => handleGenerateSpiceNetlist(true)}
            disabled={isCompilingSpice}
            className="px-2.5 py-1.5 rounded-md bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 text-xs font-semibold flex items-center space-x-1.5 transition"
            title="Compile Strict SPICE Netlist with Grid Coordinates"
          >
            <FileCode2 className="w-4 h-4" />
            <span className="hidden lg:inline font-mono">
              {isCompilingSpice ? 'Compiling...' : 'SPICE Netlist'}
            </span>
          </button>

          <button
            onClick={() => setIsNetlistOpen((o) => !o)}
            className="px-2.5 py-1.5 rounded-md bg-workbench-bg hover:bg-workbench-border border border-workbench-border text-slate-200 text-xs flex items-center space-x-1.5 transition"
          >
            <ListChecks className="w-4 h-4 text-emerald-400" />
            <span className="hidden md:inline font-mono">Netlist</span>
            <span className="px-1.5 py-0.5 text-[10px] bg-emerald-950/80 border border-emerald-500/40 text-emerald-300 rounded-full font-mono">
              {wires.length}
            </span>
          </button>

          <button
            onClick={() => setPrintMode((p) => !p)}
            className="p-1.5 rounded-md bg-workbench-bg hover:bg-workbench-border border border-workbench-border text-slate-300 transition"
            title="Toggle Light / Dark Mode"
          >
            {printMode ? (
              <Moon className="w-4 h-4" />
            ) : (
              <Sun className="w-4 h-4" />
            )}
          </button>

          <button
            onClick={() =>
              exportDiagramToPNG(components, wires, printMode, setBannerText)
            }
            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-md text-xs font-semibold flex items-center space-x-1.5 transition shadow"
          >
            <Camera className="w-4 h-4" />
            <span className="hidden sm:inline">Export PNG</span>
          </button>
        </div>
      </header>

      {/* WORKBENCH BODY */}
      <div className="flex-1 relative flex overflow-hidden">
        {/* FLOATING CANVAS CONTROLS & LIVE GRID COORDINATE READOUT (BOTTOM-LEFT) */}
        <div className="absolute bottom-4 left-8 z-20 flex items-center space-x-2">
          <div className="flex items-center space-x-1.5 bg-workbench-panel/90 backdrop-blur-md border border-workbench-border rounded-lg p-1 shadow-xl text-slate-300">
            <button
              onClick={() => setZoom((z) => Number(Math.min(z + 0.1, 2.2).toFixed(2)))}
              className="p-1.5 hover:bg-workbench-border rounded transition"
              title="Zoom In"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <span className="px-2 text-xs font-mono text-slate-200">{Math.round(zoom * 100)}%</span>
            <button
              onClick={() => setZoom((z) => Number(Math.max(z - 0.1, 0.4).toFixed(2)))}
              className="p-1.5 hover:bg-workbench-border rounded transition"
              title="Zoom Out"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <div className="w-px h-4 bg-workbench-border mx-1" />
            <button
              onClick={() => {
                setPan({ x: 60, y: 60 });
                setZoom(1.0);
              }}
              className="p-1.5 hover:bg-workbench-border rounded transition"
              title="Recenter Workbench View"
            >
              <Crosshair className="w-4 h-4" />
            </button>
          </div>

          <div className="bg-workbench-panel/90 backdrop-blur-md border border-workbench-border rounded-lg px-3 py-1.5 shadow-xl text-xs font-mono text-cyan-300">
            Grid: ({hoverGridCoord.gx}, {hoverGridCoord.gy})
          </div>
        </div>

        {/* WIRING HINT TOAST (BOTTOM-CENTER) */}
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 pointer-events-none transition-all duration-200 bg-slate-900/95 border border-slate-700 px-4 py-2 rounded-full text-xs font-mono text-slate-200 shadow-2xl flex items-center space-x-2">
          <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
          <span>{bannerText}</span>
        </div>

        {/* MAIN INTERACTIVE CANVAS VIEWPORT */}
        <div
          ref={viewportRef}
          style={{
            backgroundSize: `${100 * zoom}px ${100 * zoom}px, ${100 * zoom}px ${
              100 * zoom
            }px, ${20 * zoom}px ${20 * zoom}px, ${20 * zoom}px ${20 * zoom}px`,
            backgroundPosition: `${pan.x}px ${pan.y}px`,
          }}
          onMouseDown={(e) => {
            if ((e.target as HTMLElement).closest('.pin-terminal')) return;

            if (wiring && e.button === 0) {
              if (wiring.currentCandidate) {
                setWiring((prev) =>
                  prev
                    ? {
                        ...prev,
                        waypoints: [...prev.waypoints, { ...prev.currentCandidate! }],
                        forcedAxis: prev.currentAxis === 'H' ? 'V' : 'H',
                      }
                    : null
                );
                setBannerText(
                  `Turn anchored! Next segment locked to ${
                    wiring.currentAxis === 'H' ? 'Vertical' : 'Horizontal'
                  } (90° turn).`
                );
              }
              return;
            }

            if (e.shiftKey && e.button === 0 && !wiring) {
              const mouse = screenToWorld(e.clientX, e.clientY);
              interactionRef.current.isMarquee = true;
              interactionRef.current.marqueeStart = mouse;
              setMarquee({ x: mouse.x, y: mouse.y, w: 0, h: 0 });
              return;
            }

            const targetEl = e.target as HTMLElement;
            if (
              e.button === 0 &&
              !e.shiftKey &&
              !targetEl.closest('.canvas-part') &&
              !targetEl.closest('.wire-interactive')
            ) {
              setSelectedCompIds([]);
              setSelectedWireId(null);
            }

            if (
              e.button === 1 ||
              e.button === 2 ||
              (e.button === 0 && !wiring && !e.shiftKey && !targetEl.closest('.canvas-part'))
            ) {
              interactionRef.current.isPanning = true;
              interactionRef.current.panStart = { x: e.clientX - pan.x, y: e.clientY - pan.y };
            }
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            if (wiring) {
              if (wiring.waypoints.length > 1) {
                setWiring((prev) =>
                  prev
                    ? {
                        ...prev,
                        waypoints: prev.waypoints.slice(0, -1),
                        forcedAxis: prev.forcedAxis === 'H' ? 'V' : 'H',
                      }
                    : null
                );
                setBannerText('Stepped back one corner.');
              } else {
                setWiring(null);
                setBannerText('Click pin to wire. Multiple wires per pin allowed.');
              }
            }
          }}
          onWheel={(e) => {
            const zoomFactor = 1.1;
            const oldZoom = zoom;
            let newZoom = e.deltaY < 0 ? oldZoom * zoomFactor : oldZoom / zoomFactor;
            newZoom = Number(Math.min(Math.max(newZoom, 0.4), 2.2).toFixed(2));

            const rect = viewportRef.current?.getBoundingClientRect();
            if (!rect) return;
            const mouseWorldX = (e.clientX - rect.left - pan.x) / oldZoom;
            const mouseWorldY = (e.clientY - rect.top - pan.y) / oldZoom;

            setPan({
              x: e.clientX - rect.left - mouseWorldX * newZoom,
              y: e.clientY - rect.top - mouseWorldY * newZoom,
            });
            setZoom(newZoom);
          }}
          className="w-full h-full workbench-grid relative overflow-hidden cursor-crosshair select-none"
        >
          {/* NUMBERED X-AXIS RULER (TOP) */}
          <div className="absolute top-0 left-0 right-0 h-5 bg-workbench-panel/85 border-b border-workbench-border z-20 pointer-events-none overflow-hidden">
            {axisTicks.map((gx) => {
              const screenX = pan.x + gx * GRID_SIZE * zoom;
              if (screenX < 24 || screenX > 2600) return null;
              const isMajor = gx % 5 === 0;
              return (
                <div
                  key={`x-${gx}`}
                  style={{ left: `${screenX}px` }}
                  className="absolute top-0 bottom-0 flex flex-col items-center -translate-x-1/2"
                >
                  <span
                    className={`text-[9px] font-mono leading-4 ${
                      isMajor ? 'text-cyan-400 font-bold' : 'text-slate-500'
                    }`}
                  >
                    {zoom >= 0.75 || isMajor ? gx : ''}
                  </span>
                </div>
              );
            })}
          </div>

          {/* NUMBERED Y-AXIS RULER (LEFT) */}
          <div className="absolute top-5 left-0 bottom-0 w-6 bg-workbench-panel/85 border-r border-workbench-border z-20 pointer-events-none overflow-hidden">
            {axisTicks.map((gy) => {
              const screenY = pan.y + gy * GRID_SIZE * zoom - 20;
              if (screenY < -10 || screenY > 1800) return null;
              const isMajor = gy % 5 === 0;
              return (
                <div
                  key={`y-${gy}`}
                  style={{ top: `${screenY}px` }}
                  className="absolute left-0 right-0 flex items-center justify-center -translate-y-1/2"
                >
                  <span
                    className={`text-[9px] font-mono ${
                      isMajor ? 'text-cyan-400 font-bold' : 'text-slate-500'
                    }`}
                  >
                    {zoom >= 0.75 || isMajor ? gy : ''}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Scalable & Pannable World Space */}
          <div
            style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}
            className="absolute inset-0 origin-top-left will-change-transform"
          >
            {/* LAYER 1: BOARD BODIES / SVGs (z-5) */}
            <div className="absolute inset-0 pointer-events-none" style={{ zIndex: 5 }}>
              {components.map((comp) => {
                const cat = CATALOG.find((c) => c.id === comp.catalogId);
                if (!cat) return null;
                const hiddenPins = getConnectedPinSetForComponent(comp.id, wires);
                const isSelected = selectedCompIds.includes(comp.id);

                return (
                  <div
                    key={comp.id}
                    id={`part-${comp.id}`}
                    style={{
                      left: `${comp.x}px`,
                      top: `${comp.y}px`,
                      width: `${cat.width}px`,
                      height: `${cat.height}px`,
                      transform: `rotate(${comp.rotation || 0}deg)`,
                      transformOrigin: 'center center',
                    }}
                    onMouseDown={(e) => {
                      if ((e.target as HTMLElement).closest('.pin-terminal')) return;
                      if (
                        wiring &&
                        (comp.catalogId === 'nucleo_401re' || comp.catalogId === 'nucleo_f410rb')
                      ) {
                        return;
                      }

                      let nextSelected = selectedCompIds;
                      if (e.shiftKey) {
                        nextSelected = selectedCompIds.includes(comp.id)
                          ? selectedCompIds.filter((id) => id !== comp.id)
                          : [...selectedCompIds, comp.id];
                      } else if (!selectedCompIds.includes(comp.id)) {
                        nextSelected = [comp.id];
                      }

                      setSelectedCompIds(nextSelected);
                      setSelectedWireId(null);

                      const mouse = screenToWorld(e.clientX, e.clientY);
                      const inter = interactionRef.current;
                      inter.isDraggingGroup = true;
                      inter.dragInitialSnap = getSnapshot();
                      inter.dragStartMouse = mouse;
                      inter.dragCompStarts = nextSelected.map((id) => {
                        const c = components.find((x) => x.id === id);
                        return { id, startX: c ? c.x : 0, startY: c ? c.y : 0 };
                      });
                      inter.dragWireStarts = wires
                        .filter(
                          (w) =>
                            nextSelected.includes(w.from.compId) &&
                            nextSelected.includes(w.to.compId)
                        )
                        .map((w) => ({
                          id: w.id,
                          points: getWireRenderPoints(w, components),
                        }));

                      e.stopPropagation();
                    }}
                    className={`absolute pointer-events-auto canvas-part select-none ${
                      isSelected ? 'selected' : ''
                    }`}
                  >
                    <div className="w-full h-full pointer-events-none drop-shadow-xl">
                      <svg
                        width={cat.width}
                        height={cat.height}
                        viewBox={`0 0 ${cat.width} ${cat.height}`}
                        className="overflow-visible"
                        dangerouslySetInnerHTML={{ __html: cat.renderSVG(comp, hiddenPins) }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* LAYER 2: WIRES OVER BOARDS (z-15) */}
            <svg
              className="absolute inset-0 overflow-visible pointer-events-none w-full h-full"
              style={{ zIndex: 15 }}
            >
              <g>
                {wires.map((wire) => {
                  const points = getWireRenderPoints(wire, components);
                  if (!points || points.length < 2) return null;
                  const pathData = pointsToSmoothPath(points, 10);
                  const hex = getWireHex(wire.color, printMode);
                  const isSelected = selectedWireId === wire.id;
                  const p1 = points[0];
                  const p2 = points[points.length - 1];

                  const fromPinMeta = getPinAbsoluteCoords(
                    wire.from.compId,
                    wire.from.pinId,
                    components
                  );
                  const toPinMeta = getPinAbsoluteCoords(
                    wire.to.compId,
                    wire.to.pinId,
                    components
                  );

                  const renderEndpointLabel = (
                    ptStart: Point,
                    ptNext: Point,
                    textStr?: string
                  ) => {
                    if (!textStr) return null;
                    const dx = ptNext.x - ptStart.x;
                    const dy = ptNext.y - ptStart.y;
                    const len = Math.hypot(dx, dy) || 1;
                    const step = Math.min(26, len * 0.45);
                    const lx = ptStart.x + (dx / len) * step;
                    const ly = ptStart.y + (dy / len) * step - 9;

                    return (
                      <text
                        x={lx}
                        y={ly}
                        fontFamily="'JetBrains Mono', monospace"
                        fontSize="9"
                        fontWeight="bold"
                        textAnchor="middle"
                        fill={printMode ? '#0f172a' : '#f8fafc'}
                        stroke={printMode ? '#ffffff' : '#0b0d13'}
                        strokeWidth="3"
                        paintOrder="stroke"
                        pointerEvents="none"
                      >
                        {textStr}
                      </text>
                    );
                  };

                  return (
                    <g
                      key={wire.id}
                      className="wire-interactive pointer-events-auto"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedCompIds([]);
                        setSelectedWireId(wire.id);
                      }}
                    >
                      <path
                        d={pathData}
                        fill="none"
                        stroke="transparent"
                        strokeWidth="16"
                      />
                      <path
                        d={pathData}
                        fill="none"
                        stroke="#000000"
                        strokeWidth="5.5"
                        strokeOpacity="0.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        pointerEvents="none"
                      />
                      <path
                        d={pathData}
                        fill="none"
                        stroke={hex}
                        strokeWidth="3.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className={`wire-main-stroke ${
                          isSelected ? 'wire-selected' : ''
                        }`}
                        pointerEvents="none"
                      />
                      <circle
                        cx={p1.x}
                        cy={p1.y}
                        r="4"
                        fill={hex}
                        stroke="#0f172a"
                        strokeWidth="1.5"
                        pointerEvents="none"
                      />
                      <circle
                        cx={p2.x}
                        cy={p2.y}
                        r="4"
                        fill={hex}
                        stroke="#0f172a"
                        strokeWidth="1.5"
                        pointerEvents="none"
                      />
                      {renderEndpointLabel(
                        points[0],
                        points[1],
                        fromPinMeta?.label
                      )}
                      {renderEndpointLabel(
                        points[points.length - 1],
                        points[points.length - 2],
                        toPinMeta?.label
                      )}
                    </g>
                  );
                })}
              </g>

              {/* Rubber-band active wire */}
              {wiring && wiring.currentCandidate && (
                <path
                  d={pointsToSmoothPath(
                    [...wiring.waypoints, wiring.currentCandidate],
                    10
                  )}
                  fill="none"
                  stroke={getWireHex(activeWireColor, printMode)}
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {/* Active wiring waypoints */}
              {wiring &&
                wiring.waypoints.slice(1).map((pt, i) => (
                  <circle
                    key={i}
                    cx={pt.x}
                    cy={pt.y}
                    r="4"
                    fill="#38bdf8"
                    stroke="#0f172a"
                    strokeWidth="1.5"
                  />
                ))}

              {/* Draggable Corner Handles for Selected Wire */}
              <g className="pointer-events-auto">
                {selectedWireObj &&
                  selectedWireObj.manualWaypoints &&
                  selectedWireObj.manualWaypoints
                    .slice(1, -1)
                    .map((pt, idx) => {
                      const realIdx = idx + 1;
                      return (
                        <circle
                          key={realIdx}
                          cx={pt.x}
                          cy={pt.y}
                          r="6"
                          fill="#38bdf8"
                          stroke="#ffffff"
                          strokeWidth="2"
                          className="wire-handle"
                          onMouseDown={(e) => {
                            e.stopPropagation();
                            interactionRef.current.dragHandle = {
                              wireId: selectedWireObj.id,
                              index: realIdx,
                              initialSnap: getSnapshot(),
                            };
                          }}
                        />
                      );
                    })}
              </g>
            </svg>
            {/* LAYER 3: CLICKABLE PIN TERMINALS (z-25) */}
            <div
              className="absolute inset-0 pointer-events-none"
              style={{ zIndex: 25 }}
            >
              {components.map((comp) => {
                const cat = CATALOG.find((c) => c.id === comp.catalogId);
                if (!cat) return null;

                return (
                  <div
                    key={comp.id}
                    style={{
                      left: `${comp.x}px`,
                      top: `${comp.y}px`,
                      width: `${cat.width}px`,
                      height: `${cat.height}px`,
                      transform: `rotate(${comp.rotation || 0}deg)`,
                      transformOrigin: 'center center',
                    }}
                    className="absolute pointer-events-none"
                  >
                    {cat.pins.map((pin) => {
                      const count = pinWireCounts[`${comp.id}:${pin.id}`] || 0;
                      const absMeta = getPinAbsoluteCoords(
                        comp.id,
                        pin.id,
                        components
                      );
                      const gx = absMeta?.gridX ?? toGridCoord(comp.x + pin.x);
                      const gy = absMeta?.gridY ?? toGridCoord(comp.y + pin.y);
                      return (
                        <div
                          key={pin.id}
                          style={{ left: `${pin.x}px`, top: `${pin.y}px` }}
                          title={`${pin.name} (${pin.type}) @ Grid(${gx}, ${gy})`}
                          onMouseEnter={() =>
                            setBannerText(
                              `Terminal: ${comp.customName} → ${pin.name} [${pin.type}] @ Grid(${gx}, ${gy})`
                            )
                          }
                          onMouseLeave={() => {
                            if (!wiring) {
                              setBannerText(
                                'Strict 20px Graph Grid active. Click "SPICE Netlist" to compile.'
                              );
                            }
                          }}
                          onClick={(e) => handlePinClick(comp.id, pin.id, e)}
                          className={`pin-terminal absolute -translate-x-1/2 -translate-y-1/2 w-4 h-4 rounded bg-amber-400 border border-slate-900 flex items-center justify-center shadow pointer-events-auto ${
                            count >= 2 ? 'pin-multi-wire' : ''
                          }`}
                        >
                          <span className="w-1.5 h-1.5 rounded-sm bg-slate-950 block pointer-events-none" />
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>

            {/* LAYER 4: MARQUEE SELECTION BOX */}
            {marquee && (
              <div
                style={{
                  left: `${marquee.x}px`,
                  top: `${marquee.y}px`,
                  width: `${marquee.w}px`,
                  height: `${marquee.h}px`,
                }}
                className="absolute border-2 border-dashed border-cyan-400 bg-cyan-500/20 pointer-events-none z-50"
              />
            )}
          </div>
        </div>
        {/* RIGHT SLIDE-OUT: CONNECTION TABLE / NETLIST DRAWER */}
        <aside
          className={`absolute top-0 right-0 bottom-0 w-80 bg-workbench-panel border-l border-workbench-border z-30 shadow-2xl flex flex-col transform transition-transform duration-200 ease-in-out ${
            isNetlistOpen ? 'translate-x-0' : 'translate-x-full'
          }`}
        >
          <div className="h-14 bg-workbench-panelHeader border-b border-workbench-border px-4 flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <GitCommit className="w-4 h-4 text-emerald-400" />
              <span className="text-xs font-bold text-slate-100 uppercase tracking-wider">
                Wiring Interconnects
              </span>
            </div>
            <button
              onClick={() => setIsNetlistOpen(false)}
              className="p-1 hover:bg-workbench-border rounded text-slate-400 hover:text-slate-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-2">
            {wires.length === 0 ? (
              <div className="h-48 flex flex-col items-center justify-center text-center text-slate-500">
                <GitCommit className="w-8 h-8 stroke-1 mb-2" />
                <span className="text-xs">No wire traces routed</span>
                <span className="text-[10px] text-slate-600 mt-0.5">
                  Click any component terminal pin to start wiring
                </span>
              </div>
            ) : (
              wires.map((wire, index) => {
                const from = getPinAbsoluteCoords(
                  wire.from.compId,
                  wire.from.pinId,
                  components
                );
                const to = getPinAbsoluteCoords(
                  wire.to.compId,
                  wire.to.pinId,
                  components
                );
                const hex = getWireHex(wire.color, printMode);
                const isSelected = selectedWireId === wire.id;

                return (
                  <div
                    key={wire.id}
                    onClick={() => {
                      setSelectedCompIds([]);
                      setSelectedWireId(wire.id);
                    }}
                    className={`p-2.5 rounded-lg border text-xs font-mono cursor-pointer transition ${
                      isSelected
                        ? 'bg-blue-950/40 border-blue-500 text-slate-100 shadow'
                        : 'bg-workbench-bg border-workbench-border hover:border-workbench-borderLight text-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5 pb-1 border-b border-workbench-border/60">
                      <div className="flex items-center space-x-1.5">
                        <span
                          className="w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: hex }}
                        />
                        <span className="font-bold text-[11px] text-slate-200">
                          Trace #{index + 1}
                        </span>
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          pushHistory();
                          const nextWires = wires.filter((w) => w.id !== wire.id);
                          setWires(nextWires);
                          if (selectedWireId === wire.id) setSelectedWireId(null);
                          syncCircuit(components, nextWires);
                        }}
                        className="text-slate-500 hover:text-red-400 p-0.5"
                        title="Remove Connection"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="space-y-1 text-[11px]">
                      <div className="flex items-center justify-between space-x-1">
                        <div className="truncate">
                          <span className="text-slate-500 font-sans text-[10px] mr-1">
                            FROM:
                          </span>
                          <span className="text-blue-400 font-bold">
                            {from ? from.compName : '?'}
                          </span>
                          <span className="text-slate-400 ml-1">
                            ({from ? from.label : '?'})
                          </span>
                        </div>
                        <span className="text-[10px] text-cyan-400 flex-shrink-0">
                          [{from ? `${from.gridX},${from.gridY}` : '0,0'}]
                        </span>
                      </div>
                      <div className="flex items-center justify-between space-x-1">
                        <div className="truncate">
                          <span className="text-slate-500 font-sans text-[10px] mr-1">
                            TO:
                          </span>
                          <span className="text-emerald-400 font-bold">
                            {to ? to.compName : '?'}
                          </span>
                          <span className="text-slate-400 ml-1">
                            ({to ? to.label : '?'})
                          </span>
                        </div>
                        <span className="text-[10px] text-cyan-400 flex-shrink-0">
                          [{to ? `${to.gridX},${to.gridY}` : '0,0'}]
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="p-3 bg-workbench-panelHeader border-t border-workbench-border space-y-2">
            <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
              <span>{wires.length} Connections</span>
              <button
                onClick={() => handleGenerateSpiceNetlist(true)}
                className="px-2.5 py-1 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 rounded font-sans text-xs font-semibold flex items-center space-x-1 transition"
              >
                <FileCode2 className="w-3.5 h-3.5" />
                <span>Generate SPICE</span>
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={async () => {
                  const data = await handleGenerateSpiceNetlist(false);
                  exportNetlistCSV(
                    components,
                    wires,
                    data?.csv_rows || spiceCsvRows,
                    setBannerText
                  );
                }}
                className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded font-sans text-xs font-semibold flex items-center justify-center space-x-1.5 transition"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </button>
              <button
                onClick={() =>
                  exportNetlistTablePNG(
                    components,
                    wires,
                    printMode,
                    setBannerText
                  )
                }
                className="px-2.5 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded font-sans text-xs font-semibold flex items-center justify-center space-x-1.5 transition"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Table PNG</span>
              </button>
            </div>
          </div>
        </aside>
      </div>
      {/* MODAL: STRICT SPICE NETLIST GENERATOR */}
      {isSpiceModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-workbench-panel border border-workbench-borderLight rounded-xl shadow-2xl w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden">
            <div className="p-4 bg-workbench-panelHeader border-b border-workbench-border flex items-center justify-between">
              <div className="flex items-center space-x-2.5">
                <FileCode2 className="w-5 h-5 text-amber-400" />
                <div>
                  <h2 className="text-sm font-bold text-slate-100">
                    Compiled SPICE Netlist (.cir)
                  </h2>
                  <p className="text-[11px] font-mono text-slate-400">
                    {spiceStats.nodes} Electrical Nodes | {spiceStats.traces} Wire Traces | 1 Grid Unit = 20px
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsSpiceModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-workbench-border text-slate-400 hover:text-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 bg-[#07090e]">
              <pre className="text-xs font-mono text-emerald-300 leading-relaxed whitespace-pre overflow-x-auto select-text">
                {spiceNetlistText || '* No SPICE netlist generated yet.'}
              </pre>
            </div>

            <div className="p-3.5 bg-workbench-panelHeader border-t border-workbench-border flex flex-wrap items-center justify-between gap-2">
              <button
                onClick={() => {
                  navigator.clipboard.writeText(spiceNetlistText);
                  setSpiceCopied(true);
                  setTimeout(() => setSpiceCopied(false), 2000);
                  setBannerText('Copied SPICE netlist to clipboard!');
                }}
                className="px-3 py-1.5 rounded-md bg-workbench-bg hover:bg-workbench-border border border-workbench-border text-slate-200 text-xs font-semibold flex items-center space-x-1.5 transition"
              >
                {spiceCopied ? (
                  <Check className="w-4 h-4 text-emerald-400" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
                <span>{spiceCopied ? 'Copied!' : 'Copy SPICE'}</span>
              </button>

              <div className="flex items-center space-x-2">
                <button
                  onClick={() =>
                    exportNetlistCSV(
                      components,
                      wires,
                      spiceCsvRows,
                      setBannerText
                    )
                  }
                  className="px-3 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center space-x-1.5 transition"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  <span>Download .CSV</span>
                </button>
                <button
                  onClick={() =>
                    downloadSpiceFile(spiceNetlistText, setBannerText)
                  }
                  className="px-3.5 py-1.5 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold flex items-center space-x-1.5 transition"
                >
                  <Download className="w-4 h-4" />
                  <span>Download .CIR</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ADD COMPONENT DIALOG */}
      {isPartModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center">
          <div className="bg-workbench-panel border border-workbench-borderLight rounded-xl shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden">
            <div className="p-4 bg-workbench-panelHeader border-b border-workbench-border flex items-center justify-between">
              <div className="flex items-center space-x-3 flex-1 mr-4">
                <Search className="w-5 h-5 text-slate-400" />
                <input
                  type="text"
                  autoFocus
                  value={partSearch}
                  onChange={(e) => setPartSearch(e.target.value)}
                  placeholder="Search components (STM32 Bluepill, Nucleo F401RE, 28BYJ-48 Stepper, AT89S52, LCD)..."
                  className="w-full bg-workbench-bg border border-workbench-border rounded-lg px-3 py-1.5 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-500"
                />
              </div>
              <button
                onClick={() => {
                  setIsPartModalOpen(false);
                  setPartSearch('');
                }}
                className="p-1.5 rounded-lg hover:bg-workbench-border text-slate-400 hover:text-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-4 py-2 border-b border-workbench-border flex space-x-2 text-xs overflow-x-auto bg-workbench-bg/50">
              {[
                { key: 'all', label: `All Hardware (${CATALOG.length})` },
                { key: 'mcu', label: 'Microcontrollers' },
                { key: 'actuator', label: 'Motors & Actuators' },
                { key: 'instrument', label: 'Instruments' },
                { key: 'sensor', label: 'Sensors & Display' },
                { key: 'discrete', label: 'Switches & Passives' },
                { key: 'interface', label: 'Interfaces' },
              ].map((cat) => (
                <button
                  key={cat.key}
                  onClick={() => setPartCategory(cat.key)}
                  className={`px-3 py-1 rounded-full font-medium transition whitespace-nowrap ${
                    partCategory === cat.key
                      ? 'bg-blue-600 text-white'
                      : 'bg-workbench-panel hover:bg-workbench-border text-slate-300'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
              {filteredCatalog.length === 0 ? (
                <div className="col-span-2 text-center py-10 text-slate-500 text-xs font-mono">
                  No matching hardware components found.
                </div>
              ) : (
                filteredCatalog.map((item) => (
                  <div
                    key={item.id}
                    onClick={() => spawnComponent(item.id)}
                    className="p-3 rounded-lg bg-workbench-bg hover:bg-workbench-border border border-workbench-border hover:border-blue-500/50 cursor-pointer transition flex items-start space-x-3 group"
                  >
                    <div className="w-12 h-12 rounded bg-workbench-panel border border-workbench-border flex items-center justify-center text-blue-400 group-hover:scale-105 transition flex-shrink-0">
                      <Cpu className="w-6 h-6" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-100 group-hover:text-blue-400 truncate">
                          {item.name}
                        </span>
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 font-mono">
                          {item.partNumber}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-400 line-clamp-2 mt-0.5 leading-relaxed">
                        {item.desc}
                      </div>
                      <div className="text-[9px] text-slate-500 font-mono mt-1">
                        {item.pins.length} Terminals • {item.width}x{item.height}px
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: AUTO-CONNECT BLOCK */}
      {isAutoConnectOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center">
          <div className="bg-workbench-panel border border-workbench-borderLight rounded-xl shadow-2xl w-full max-w-xl flex flex-col overflow-hidden font-mono">
            <div className="p-4 bg-workbench-panelHeader border-b border-workbench-border flex items-center justify-between font-sans">
              <div className="flex items-center space-x-2">
                <Zap className="w-5 h-5 text-emerald-400" />
                <span className="text-sm font-bold text-slate-100">
                  Auto-Connect Block (Batch Queue)
                </span>
              </div>
              <button
                onClick={() => setIsAutoConnectOpen(false)}
                className="p-1.5 rounded-lg hover:bg-workbench-border text-slate-400 hover:text-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] text-slate-400 uppercase mb-1">
                    Source Component
                  </label>
                  <select
                    value={acFromComp}
                    onChange={(e) => {
                      const newId = e.target.value;
                      setAcFromComp(newId);
                      const comp = components.find((c) => c.id === newId);
                      const cat = CATALOG.find((item) => item.id === comp?.catalogId);
                      setAcFromPin(cat?.pins[0]?.id || '');
                    }}
                    className="w-full bg-workbench-bg border border-workbench-border rounded p-2 text-slate-200 text-xs"
                  >
                    {components.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.customName} ({c.id.substring(5, 10)})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] text-slate-400 uppercase mb-1">
                    Source Pin
                  </label>
                  <select
                    value={acFromPin}
                    onChange={(e) => setAcFromPin(e.target.value)}
                    className="w-full bg-workbench-bg border border-workbench-border rounded p-2 text-slate-200 text-xs"
                  >
                    {(
                      CATALOG.find(
                        (item) =>
                          item.id ===
                          components.find((c) => c.id === acFromComp)?.catalogId
                      )?.pins || []
                    ).map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.type})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] text-slate-400 uppercase mb-1">
                    Destination Component
                  </label>
                  <select
                    value={acToComp}
                    onChange={(e) => {
                      const newId = e.target.value;
                      setAcToComp(newId);
                      const comp = components.find((c) => c.id === newId);
                      const cat = CATALOG.find((item) => item.id === comp?.catalogId);
                      setAcToPin(cat?.pins[0]?.id || '');
                    }}
                    className="w-full bg-workbench-bg border border-workbench-border rounded p-2 text-slate-200 text-xs"
                  >
                    {components.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.customName} ({c.id.substring(5, 10)})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] text-slate-400 uppercase mb-1">
                    Destination Pin
                  </label>
                  <select
                    value={acToPin}
                    onChange={(e) => setAcToPin(e.target.value)}
                    className="w-full bg-workbench-bg border border-workbench-border rounded p-2 text-slate-200 text-xs"
                  >
                    {(
                      CATALOG.find(
                        (item) =>
                          item.id ===
                          components.find((c) => c.id === acToComp)?.catalogId
                      )?.pins || []
                    ).map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.type})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <div className="flex items-center space-x-2">
                  <span className="text-[10px] text-slate-400 uppercase">
                    Wire Color:
                  </span>
                  <select
                    value={acColor}
                    onChange={(e) => setAcColor(e.target.value)}
                    className="bg-workbench-bg border border-workbench-border rounded px-2 py-1 text-slate-200 text-xs"
                  >
                    <option value="red">Red (Power)</option>
                    <option value="theme_bw">Black / White</option>
                    <option value="green">Green (Signal)</option>
                    <option value="orange">Orange (Data)</option>
                    <option value="blue">Blue (Comm)</option>
                    <option value="yellow">Yellow (Clock)</option>
                    <option value="purple">Purple (Ctrl)</option>
                  </select>
                </div>
                <button
                  onClick={handleAddToAcQueue}
                  className="px-3 py-1.5 rounded bg-blue-600 hover:bg-blue-500 text-white font-sans font-semibold text-xs"
                >
                  + Add Connection
                </button>
              </div>

              {/* Queued Connections List */}
              <div className="border border-workbench-border rounded-lg bg-workbench-bg p-2.5 max-h-36 overflow-y-auto space-y-1.5">
                {acQueue.length === 0 ? (
                  <div className="text-slate-500 text-center py-2">
                    Queue is empty. Click &quot;+ Add Connection&quot; to queue
                    multiple wires.
                  </div>
                ) : (
                  acQueue.map((item, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between bg-workbench-panel px-2.5 py-1.5 rounded border border-workbench-border text-[11px]"
                    >
                      <span className="text-slate-200 truncate">
                        {idx + 1}. {item.label}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setAcQueue((q) => q.filter((_, i) => i !== idx))
                        }
                        className="text-red-400 hover:text-red-300 ml-2 font-bold"
                      >
                        ✕
                      </button>
                    </div>
                  ))
                )}
              </div>

              <div className="pt-2 flex items-center justify-end space-x-2 font-sans">
                <button
                  onClick={() => setIsAutoConnectOpen(false)}
                  className="px-4 py-2 rounded bg-workbench-bg hover:bg-workbench-border text-slate-300 text-xs"
                >
                  Cancel
                </button>
                <button
                  onClick={executeAutoConnectAll}
                  className="px-4 py-2 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs"
                >
                  Connect All (Enter)
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
