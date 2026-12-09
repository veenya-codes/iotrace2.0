import { CATALOG, getWireHex } from '../data/catalog';

export const GRID_SIZE = 20;

export interface Point {
  x: number;
  y: number;
}

export interface CanvasComponent {
  id: string;
  catalogId: string;
  customName: string;
  x: number;
  y: number;
  rotation: number;
}

export interface WireConnection {
  id: string;
  from: { compId: string; pinId: string };
  to: { compId: string; pinId: string };
  color: string;
  manualWaypoints?: Point[] | null;
}

export interface SpiceCsvRow {
  trace: number;
  spiceNode: number;
  fromDesignator: string;
  fromComponent: string;
  fromPin: string;
  fromGridX: number;
  fromGridY: number;
  toDesignator: string;
  toComponent: string;
  toPin: string;
  toGridX: number;
  toGridY: number;
  wireColor: string;
}

export function snap(val: number, step = GRID_SIZE): number {
  return Math.round(val / step) * step;
}

export function toGridCoord(px: number): number {
  return Math.round(px / GRID_SIZE);
}

export function calculateManhattanSegment(
  lastPt: Point,
  mouse: Point,
  forcedAxis: 'H' | 'V' | null
): { point: Point; axis: 'H' | 'V' } {
  const mx = snap(mouse.x, GRID_SIZE);
  const my = snap(mouse.y, GRID_SIZE);

  if (forcedAxis === 'H') {
    return { point: { x: mx, y: lastPt.y }, axis: 'H' };
  }
  if (forcedAxis === 'V') {
    return { point: { x: lastPt.x, y: my }, axis: 'V' };
  }

  const dx = Math.abs(mx - lastPt.x);
  const dy = Math.abs(my - lastPt.y);
  if (dx >= dy) {
    return { point: { x: mx, y: lastPt.y }, axis: 'H' };
  } else {
    return { point: { x: lastPt.x, y: my }, axis: 'V' };
  }
}
export function pointsToSmoothPath(pts: Point[], radius = 10): string {
  if (!pts || pts.length < 2) return '';
  if (pts.length === 2) {
    return `M ${pts[0].x} ${pts[0].y} L ${pts[1].x} ${pts[1].y}`;
  }

  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const next = pts[i + 1];

    const d1x = curr.x - prev.x;
    const d1y = curr.y - prev.y;
    const len1 = Math.hypot(d1x, d1y);

    const d2x = next.x - curr.x;
    const d2y = next.y - curr.y;
    const len2 = Math.hypot(d2x, d2y);

    const r = Math.min(radius, len1 / 2, len2 / 2);

    if (r < 1) {
      d += ` L ${curr.x} ${curr.y}`;
      continue;
    }

    const startX = curr.x - (d1x / len1) * r;
    const startY = curr.y - (d1y / len1) * r;
    const endX = curr.x + (d2x / len2) * r;
    const endY = curr.y + (d2y / len2) * r;

    d += ` L ${startX} ${startY} Q ${curr.x} ${curr.y} ${endX} ${endY}`;
  }
  d += ` L ${pts[pts.length - 1].x} ${pts[pts.length - 1].y}`;
  return d;
}

export function getPinAbsoluteCoords(
  compId: string,
  pinId: string,
  components: CanvasComponent[]
) {
  const comp = components.find((c) => c.id === compId);
  if (!comp) return null;
  const cat = CATALOG.find((item) => item.id === comp.catalogId);
  if (!cat) return null;
  const pin = cat.pins.find((p) => p.id === pinId);
  if (!pin) return null;

  const rad = ((comp.rotation || 0) * Math.PI) / 180;
  const cx = cat.width / 2;
  const cy = cat.height / 2;

  const rx = (pin.x - cx) * Math.cos(rad) - (pin.y - cy) * Math.sin(rad) + cx;
  const ry = (pin.x - cx) * Math.sin(rad) + (pin.y - cy) * Math.cos(rad) + cy;

  const absX = comp.x + rx;
  const absY = comp.y + ry;

  return {
    x: absX,
    y: absY,
    gridX: toGridCoord(absX),
    gridY: toGridCoord(absY),
    name: pin.name,
    label: pin.label,
    type: pin.type,
    compName: comp.customName || cat.name,
  };
}

export function buildSpiceCompilePayload(
  components: CanvasComponent[],
  wires: WireConnection[]
) {
  return {
    components: components.map((comp) => {
      const cat = CATALOG.find((item) => item.id === comp.catalogId);
      const pinsMeta = (cat?.pins || []).map((p) => {
        const coords = getPinAbsoluteCoords(comp.id, p.id, components);
        return {
          id: p.id,
          name: p.name,
          label: p.label,
          type: p.type,
          absX: coords ? coords.x : comp.x + p.x,
          absY: coords ? coords.y : comp.y + p.y,
          gridX: coords ? coords.gridX : toGridCoord(comp.x + p.x),
          gridY: coords ? coords.gridY : toGridCoord(comp.y + p.y),
        };
      });
      return {
        id: comp.id,
        catalogId: comp.catalogId,
        customName: comp.customName,
        x: comp.x,
        y: comp.y,
        rotation: comp.rotation || 0,
        pins: pinsMeta,
      };
    }),
    wires,
  };
}
export function getWireRenderPoints(
  wire: WireConnection,
  components: CanvasComponent[]
): Point[] | null {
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
  if (!from || !to) return null;

  if (wire.manualWaypoints && wire.manualWaypoints.length >= 2) {
    const pts = wire.manualWaypoints.map((p) => ({ ...p }));
    pts[0] = { x: from.x, y: from.y };
    pts[pts.length - 1] = { x: to.x, y: to.y };
    return pts;
  }

  const dx = Math.abs(to.x - from.x);
  const dy = Math.abs(to.y - from.y);
  const mid = dx >= dy ? { x: to.x, y: from.y } : { x: from.x, y: to.y };
  return [{ x: from.x, y: from.y }, mid, { x: to.x, y: to.y }];
}

export function getConnectedPinSetForComponent(
  compId: string,
  wires: WireConnection[]
): Set<string> {
  const set = new Set<string>();
  wires.forEach((w) => {
    if (w.from.compId === compId) set.add(w.from.pinId);
    if (w.to.compId === compId) set.add(w.to.pinId);
  });
  return set;
}

export function exportNetlistCSV(
  components: CanvasComponent[],
  wires: WireConnection[],
  csvRowsFromBackend: SpiceCsvRow[] | null,
  onStatus: (msg: string) => void
) {
  if (wires.length === 0) {
    onStatus('Netlist is empty — connect at least one wire first.');
    return;
  }

  const headers = [
    'Trace #',
    'SPICE Node',
    'Source Designator',
    'Source Component',
    'Source Pin',
    'Source Grid X',
    'Source Grid Y',
    'Dest Designator',
    'Dest Component',
    'Dest Pin',
    'Dest Grid X',
    'Dest Grid Y',
    'Wire Color',
  ];

  const rows =
    csvRowsFromBackend && csvRowsFromBackend.length > 0
      ? csvRowsFromBackend.map((r) => [
          r.trace,
          r.spiceNode,
          r.fromDesignator,
          r.fromComponent,
          r.fromPin,
          r.fromGridX,
          r.fromGridY,
          r.toDesignator,
          r.toComponent,
          r.toPin,
          r.toGridX,
          r.toGridY,
          r.wireColor.toUpperCase(),
        ])
      : wires.map((w, idx) => {
          const from = getPinAbsoluteCoords(
            w.from.compId,
            w.from.pinId,
            components
          );
          const to = getPinAbsoluteCoords(w.to.compId, w.to.pinId, components);
          const fallbackNode = from
            ? from.gridX * 1000 + from.gridY
            : 100001 + idx;
          return [
            idx + 1,
            fallbackNode,
            'X?',
            from?.compName || 'Unknown',
            from?.name || '?',
            from?.gridX ?? 0,
            from?.gridY ?? 0,
            'X?',
            to?.compName || 'Unknown',
            to?.name || '?',
            to?.gridX ?? 0,
            to?.gridY ?? 0,
            w.color.toUpperCase(),
          ];
        });

  const escapeCsv = (val: string | number) => {
    const str = String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const csvContent = [
    headers.map(escapeCsv).join(','),
    ...rows.map((r) => r.map(escapeCsv).join(',')),
  ].join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `iotrace_netlist_${Date.now()}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  onStatus('Exported Netlist CSV with Grid Coordinates & SPICE Nodes!');
}

export function downloadSpiceFile(
  spiceText: string,
  onStatus: (msg: string) => void
) {
  if (!spiceText.trim()) {
    onStatus('Generate the SPICE netlist first before downloading.');
    return;
  }
  const blob = new Blob([spiceText], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `iotrace_circuit_${Date.now()}.cir`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  onStatus('Downloaded SPICE Netlist (.cir)!');
}

export function exportDiagramToPNG(
  components: CanvasComponent[],
  wires: WireConnection[],
  printMode: boolean,
  onStatus: (msg: string) => void
) {
  if (components.length === 0) {
    alert('Canvas is empty. Add parts and route wires first.');
    return;
  }

  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;

  components.forEach((c) => {
    const cat = CATALOG.find((item) => item.id === c.catalogId);
    if (!cat) return;
    minX = Math.min(minX, c.x);
    minY = Math.min(minY, c.y);
    maxX = Math.max(maxX, c.x + cat.width);
    maxY = Math.max(maxY, c.y + cat.height);
  });

  wires.forEach((w) => {
    const pts = getWireRenderPoints(w, components);
    if (pts) {
      pts.forEach((p) => {
        minX = Math.min(minX, p.x);
        minY = Math.min(minY, p.y);
        maxX = Math.max(maxX, p.x);
        maxY = Math.max(maxY, p.y);
      });
    }
  });

  if (!isFinite(minX) || !isFinite(minY)) {
    minX = 0;
    minY = 0;
    maxX = 800;
    maxY = 600;
  }

  const pad = 80;
  minX = Math.floor(minX - pad);
  minY = Math.floor(minY - pad);
  maxX = Math.ceil(maxX + pad);
  maxY = Math.ceil(maxY + pad);

  const w = Math.max(200, maxX - minX);
  const h = Math.max(200, maxY - minY);
  const exportScale = 3;

  const minorStroke = printMode
    ? 'rgba(148, 163, 184, 0.18)'
    : 'rgba(148, 163, 184, 0.08)';
  const majorStroke = printMode
    ? 'rgba(100, 116, 139, 0.32)'
    : 'rgba(148, 163, 184, 0.18)';

  let svgContent = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${w * exportScale}" height="${h * exportScale}" viewBox="${minX} ${minY} ${w} ${h}">
      <defs>
        <pattern id="minor-grid" width="20" height="20" patternUnits="userSpaceOnUse">
          <path d="M 20 0 L 0 0 0 20" fill="none" stroke="${minorStroke}" stroke-width="1" />
        </pattern>
        <pattern id="major-grid" width="100" height="100" patternUnits="userSpaceOnUse">
          <path d="M 100 0 L 0 0 0 100" fill="none" stroke="${majorStroke}" stroke-width="1.2" />
        </pattern>
      </defs>
      <rect x="${minX}" y="${minY}" width="${w}" height="${h}" fill="${printMode ? '#f8fafc' : '#0b0d13'}" />
      <rect x="${minX}" y="${minY}" width="${w}" height="${h}" fill="url(#minor-grid)" />
      <rect x="${minX}" y="${minY}" width="${w}" height="${h}" fill="url(#major-grid)" />
  `;


  components.forEach((c) => {
    const cat = CATALOG.find((item) => item.id === c.catalogId);
    if (!cat) return;
    const hiddenPins = getConnectedPinSetForComponent(c.id, wires);
    const liveSvgEl = document.querySelector(`#part-${c.id} svg`);
    const compSvg = liveSvgEl
      ? new XMLSerializer().serializeToString(liveSvgEl)
      : cat.renderSVG(c, hiddenPins);

    svgContent += `
      <g transform="translate(${c.x}, ${c.y}) rotate(${c.rotation || 0}, ${cat.width / 2}, ${cat.height / 2})">
        ${compSvg}
      </g>
    `;
  });

  wires.forEach((wire) => {
    const points = getWireRenderPoints(wire, components);
    if (!points || points.length < 2) return;
    const pathData = pointsToSmoothPath(points, 10);
    const hex = getWireHex(wire.color, printMode);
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

    const buildLabelSVG = (ptStart: Point, ptNext: Point, textStr?: string) => {
      if (!textStr) return '';
      const safeText = String(textStr)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
      const dx = ptNext.x - ptStart.x;
      const dy = ptNext.y - ptStart.y;
      const len = Math.hypot(dx, dy) || 1;
      const step = Math.min(26, len * 0.45);
      const lx = ptStart.x + (dx / len) * step;
      const ly = ptStart.y + (dy / len) * step - 9;
      const fillCol = printMode ? '#0f172a' : '#f8fafc';
      const strokeCol = printMode ? '#ffffff' : '#0b0d13';
      return `<text x="${lx}" y="${ly}" font-family="monospace" font-size="9" font-weight="bold" text-anchor="middle" fill="${fillCol}" stroke="${strokeCol}" stroke-width="3" paint-order="stroke">${safeText}</text>`;
    };

    svgContent += `
      <g>
        <path d="${pathData}" fill="none" stroke="#000000" stroke-width="5.5" stroke-opacity="0.5" stroke-linecap="round" stroke-linejoin="round" />
        <path d="${pathData}" fill="none" stroke="${hex}" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" />
        <circle cx="${p1.x}" cy="${p1.y}" r="4" fill="${hex}" stroke="#0f172a" stroke-width="1.5" />
        <circle cx="${p2.x}" cy="${p2.y}" r="4" fill="${hex}" stroke="#0f172a" stroke-width="1.5" />
        ${buildLabelSVG(points[0], points[1], fromPinMeta?.label)}
        ${buildLabelSVG(points[points.length - 1], points[points.length - 2], toPinMeta?.label)}
      </g>
    `;
  });

  components.forEach((c) => {
    const cat = CATALOG.find((item) => item.id === c.catalogId);
    if (!cat) return;
    svgContent += `
      <g transform="translate(${c.x}, ${c.y}) rotate(${c.rotation || 0}, ${cat.width / 2}, ${cat.height / 2})">
        ${cat.pins
          .map(
            (pin) => `
          <circle cx="${pin.x}" cy="${pin.y}" r="3.5" fill="#f59e0b" stroke="#0f172a" stroke-width="1.2" />
          <circle cx="${pin.x}" cy="${pin.y}" r="1.5" fill="#0f172a" />
        `
          )
          .join('')}
      </g>
    `;
  });

  svgContent += `</svg>`;

  const svgBlob = new Blob([svgContent], {
    type: 'image/svg+xml;charset=utf-8',
  });
  const url = URL.createObjectURL(svgBlob);
  const img = new Image();

  img.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = w * exportScale;
    canvas.height = h * exportScale;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0);
    }
    URL.revokeObjectURL(url);

    const a = document.createElement('a');
    a.download = `iotrace_circuit_diagram_${Date.now()}.png`;
    a.href = canvas.toDataURL('image/png');
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    onStatus('Exported high-resolution circuit diagram PNG!');
  };

  img.src = url;
}
export function exportNetlistTablePNG(
  components: CanvasComponent[],
  wires: WireConnection[],
  printMode: boolean,
  onStatus: (msg: string) => void
) {
  if (wires.length === 0) {
    onStatus('Netlist is empty — connect at least one wire first.');
    return;
  }

  const headers = [
    '#',
    'Source Component',
    'Source Pin',
    'Src Grid',
    'Destination Component',
    'Destination Pin',
    'Dest Grid',
    'Trace Color',
  ];
  const rows = wires.map((w, idx) => {
    const from = getPinAbsoluteCoords(w.from.compId, w.from.pinId, components);
    const to = getPinAbsoluteCoords(w.to.compId, w.to.pinId, components);
    const colorLabel =
      w.color === 'theme_bw'
        ? printMode
          ? 'BLACK'
          : 'WHITE'
        : w.color.toUpperCase();
    return {
      cells: [
        String(idx + 1),
        from?.compName || 'Unknown',
        from?.name || '?',
        from ? `(${from.gridX},${from.gridY})` : '(0,0)',
        to?.compName || 'Unknown',
        to?.name || '?',
        to ? `(${to.gridX},${to.gridY})` : '(0,0)',
        colorLabel,
      ],
      hex: getWireHex(w.color, printMode),
    };
  });

  const scale = 2;
  const padX = 20;
  const headerHeight = 64;
  const rowHeight = 36;
  const tableHeaderHeight = 40;
  const footerHeight = 32;

  const tempCanvas = document.createElement('canvas');
  const tCtx = tempCanvas.getContext('2d')!;
  tCtx.font = 'bold 13px "JetBrains Mono", monospace';

  const colWidths = headers.map((h, colIdx) => {
    let maxW = tCtx.measureText(h).width;
    rows.forEach((r) => {
      const w =
        tCtx.measureText(r.cells[colIdx]).width + (colIdx === 7 ? 24 : 0);
      if (w > maxW) maxW = w;
    });
    return Math.ceil(maxW + 28);
  });

  const totalTableWidth = colWidths.reduce((a, b) => a + b, 0);
  const canvasWidth = totalTableWidth + padX * 2;
  const canvasHeight =
    headerHeight +
    tableHeaderHeight +
    rows.length * rowHeight +
    footerHeight +
    16;

  const canvas = document.createElement('canvas');
  canvas.width = canvasWidth * scale;
  canvas.height = canvasHeight * scale;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);

  const bgMain = printMode ? '#ffffff' : '#0c0e14';
  const bgHeader = printMode ? '#f1f5f9' : '#161922';
  const bgRowEven = printMode ? '#ffffff' : '#0f1118';
  const bgRowOdd = printMode ? '#f8fafc' : '#131620';
  const borderCol = printMode ? '#cbd5e1' : '#2a3040';
  const textPrimary = printMode ? '#0f172a' : '#f8fafc';
  const textMuted = printMode ? '#475569' : '#94a3b8';

  ctx.fillStyle = bgMain;
  ctx.fillRect(0, 0, canvasWidth, canvasHeight);

  ctx.fillStyle = textPrimary;
  ctx.font = 'bold 18px "JetBrains Mono", monospace';
  ctx.fillText('WIRING NETLIST (GRID COORDINATES)', padX, 32);

  ctx.fillStyle = textMuted;
  ctx.font = '12px "Inter", sans-serif';
  ctx.fillText(`Total Connections: ${rows.length} | 1 Grid Unit = 20px`, padX, 52);

  let curY = headerHeight;
  ctx.fillStyle = bgHeader;
  ctx.fillRect(padX, curY, totalTableWidth, tableHeaderHeight);
  ctx.strokeStyle = borderCol;
  ctx.lineWidth = 1;
  ctx.strokeRect(padX, curY, totalTableWidth, tableHeaderHeight);

  let curX = padX;
  ctx.fillStyle = printMode ? '#0f172a' : '#38bdf8';
  ctx.font = 'bold 12px "JetBrains Mono", monospace';
  ctx.textBaseline = 'middle';

  headers.forEach((h, i) => {
    ctx.fillText(h, curX + 12, curY + tableHeaderHeight / 2);
    if (i > 0) {
      ctx.beginPath();
      ctx.moveTo(curX, curY);
      ctx.lineTo(curX, curY + tableHeaderHeight);
      ctx.stroke();
    }
    curX += colWidths[i];
  });

  curY += tableHeaderHeight;

  rows.forEach((row, rIdx) => {
    ctx.fillStyle = rIdx % 2 === 0 ? bgRowEven : bgRowOdd;
    ctx.fillRect(padX, curY, totalTableWidth, rowHeight);
    ctx.strokeStyle = borderCol;
    ctx.strokeRect(padX, curY, totalTableWidth, rowHeight);

    let cellX = padX;
    ctx.font = '12px "JetBrains Mono", monospace';

    row.cells.forEach((val, cIdx) => {
      if (cIdx > 0) {
        ctx.beginPath();
        ctx.moveTo(cellX, curY);
        ctx.lineTo(cellX, curY + rowHeight);
        ctx.stroke();
      }

      if (cIdx === 7) {
        ctx.fillStyle = row.hex;
        ctx.beginPath();
        ctx.arc(cellX + 16, curY + rowHeight / 2, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = printMode ? '#64748b' : '#ffffff';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.strokeStyle = borderCol;

        ctx.fillStyle = textPrimary;
        ctx.fillText(val, cellX + 28, curY + rowHeight / 2);
      } else {
        ctx.fillStyle = cIdx === 0 ? textMuted : textPrimary;
        ctx.fillText(val, cellX + 12, curY + rowHeight / 2);
      }

      cellX += colWidths[cIdx];
    });

    curY += rowHeight;
  });

  const link = document.createElement('a');
  link.download = `iotrace_netlist_table_${Date.now()}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();

  onStatus('Downloaded high-resolution Netlist Table PNG!');
}
