export interface PinDefinition {
  id: string;
  name: string;
  label: string;
  type: string;
  x: number;
  y: number;
  side?: 'left' | 'right';
}

export interface CatalogItem {
  id: string;
  name: string;
  category:
    | 'mcu'
    | 'actuator'
    | 'instrument'
    | 'sensor'
    | 'discrete'
    | 'interface';
  partNumber: string;
  desc: string;
  width: number;
  height: number;
  pins: PinDefinition[];
  renderSVG: (comp?: any, hiddenPins?: Set<string>) => string;
}

export const WIRE_PALETTE = [
  { id: 'red', hex: '#ef4444', name: 'Power (+5V / +3.3V)' },
  {
    id: 'theme_bw',
    hex: '#ffffff',
    name: 'Ground / Neutral (White in Dark, Black in Light)',
  },
  { id: 'green', hex: '#22c55e', name: 'Signal (GPIO)' },
  { id: 'orange', hex: '#f97316', name: 'Data / Bus' },
  { id: 'blue', hex: '#3b82f6', name: 'Communication' },
  { id: 'yellow', hex: '#eab308', name: 'Clock (SCL/SCK)' },
  { id: 'purple', hex: '#a855f7', name: 'Control' },
];

export function getWireHex(colorId: string, printMode: boolean): string {
  if (colorId === 'theme_bw' || colorId === 'black' || colorId === 'white') {
    return printMode ? '#0f172a' : '#ffffff';
  }
  return WIRE_PALETTE.find((c) => c.id === colorId)?.hex || '#ef4444';
}

function createNucleoDefinition(
  id: string,
  name: string,
  partNumber: string,
  freqText: string
): CatalogItem {
  const w = 440;
  const h = 540;
  const pins: PinDefinition[] = [];
  const isF410 = id === 'nucleo_f410rb';

  const cn7Left = [
    'PC10', 'PC12', 'VDD', 'BOOT0', 'NC', 'NC', 'PA13', 'PA14', 'PA15',
    'GND', 'PB7', 'PC13', 'PC14', 'PC15', 'PH0', 'PH1', 'VBAT', 'PC2', 'PC3',
  ];
  const cn7Right = [
    'PC11', isF410 ? 'PB11' : 'PD2', 'E5V', 'GND', 'NC', 'IOREF', 'RESET',
    '+3V3', '+5V', 'GND', 'GND', 'VIN', 'NC', 'PA0', 'PA1', 'PA4', 'PB0', 'PC1', 'PC0',
  ];

  for (let i = 0; i < 19; i++) {
    const py = 160 + i * 20;
    pins.push({
      id: `cn7_l_${i}`,
      name: `CN7-${i * 2 + 1} (${cn7Left[i]})`,
      label: cn7Left[i],
      type: cn7Left[i] === 'GND' ? 'GND' : cn7Left[i].includes('V') ? 'PWR' : 'GPIO',
      x: 40,
      y: py,
      side: 'left',
    });
    pins.push({
      id: `cn7_r_${i}`,
      name: `CN7-${i * 2 + 2} (${cn7Right[i]})`,
      label: cn7Right[i],
      type: cn7Right[i] === 'GND' ? 'GND' : cn7Right[i].includes('V') ? 'PWR' : 'GPIO',
      x: 60,
      y: py,
      side: 'left',
    });
  }

  const cn10Left = [
    'PC9', 'PB8', 'PB9', 'AVDD', 'GND', 'PA5', 'PA6', 'PA7', 'PB6',
    'PC7', 'PA9', 'PA8', 'PB10', 'PB4', 'PB5', 'PB3', 'PA10', 'PA2', 'PA3',
  ];
  const cn10Right = [
    'PC8', 'PC6', 'PC5', 'U5V', 'NC', 'PA12', 'PA11', 'PB12', 'NC',
    'GND', 'PB2', 'PB1', 'PB15', 'PB14', 'PB13', 'AGND', 'PC4', 'NC', 'NC',
  ];

  for (let i = 0; i < 19; i++) {
    const py = 160 + i * 20;
    pins.push({
      id: `cn10_l_${i}`,
      name: `CN10-${i * 2 + 1} (${cn10Left[i]})`,
      label: cn10Left[i],
      type: cn10Left[i].includes('GND') ? 'GND' : cn10Left[i].includes('V') ? 'PWR' : 'GPIO',
      x: 380,
      y: py,
      side: 'right',
    });
    pins.push({
      id: `cn10_r_${i}`,
      name: `CN10-${i * 2 + 2} (${cn10Right[i]})`,
      label: cn10Right[i],
      type: cn10Right[i].includes('GND') ? 'GND' : cn10Right[i].includes('V') ? 'PWR' : 'GPIO',
      x: 400,
      y: py,
      side: 'right',
    });
  }

  const leftPwr = ['NC', 'IOREF', 'RESET', '+3V3', '+5V', 'GND', 'GND', 'VIN'];
  leftPwr.forEach((lbl, i) => {
    pins.push({
      id: `ard_pwr_${i}`,
      name: `CN6 (${lbl})`,
      label: lbl,
      type: lbl.includes('GND') ? 'GND' : lbl.includes('V') ? 'PWR' : 'CTRL',
      x: 100,
      y: 180 + i * 20,
      side: 'right',
    });
  });

  const leftAnalog = ['A0', 'A1', 'A2', 'A3', 'A4', 'A5'];
  leftAnalog.forEach((lbl, i) => {
    pins.push({
      id: `ard_ana_${i}`,
      name: `CN8 (${lbl})`,
      label: lbl,
      type: 'ADC',
      x: 100,
      y: 360 + i * 20,
      side: 'right',
    });
  });

  const rightDigHigh = ['D15', 'D14', 'AVDD', 'GND', 'D13', 'D12', 'D11', 'D10', 'D9', 'D8'];
  rightDigHigh.forEach((lbl, i) => {
    pins.push({
      id: `ard_digh_${i}`,
      name: `CN5 (${lbl})`,
      label: lbl,
      type: lbl.includes('GND') ? 'GND' : lbl.includes('AVDD') ? 'PWR' : 'GPIO',
      x: 340,
      y: 160 + i * 20,
      side: 'left',
    });
  });

  const rightDigLow = ['D7', 'D6', 'D5', 'D4', 'D3', 'D2', 'D1', 'D0'];
  rightDigLow.forEach((lbl, i) => {
    pins.push({
      id: `ard_digl_${i}`,
      name: `CN9 (${lbl})`,
      label: lbl,
      type: 'GPIO',
      x: 340,
      y: 380 + i * 20,
      side: 'left',
    });
  });
  return {
    id,
    name,
    category: 'mcu',
    partNumber,
    desc: `STMicroelectronics ARM Cortex-M4 Nucleo-64 (${freqText}) with 20px grid-aligned CN5-CN10 pinouts.`,
    width: w,
    height: h,
    pins,
    renderSVG: () => `
      <g>
        <rect x="0" y="0" width="${w}" height="${h}" rx="12" fill="#eef0f3" stroke="#94a3b8" stroke-width="2"/>
        <rect x="${w / 2 - 26}" y="4" width="52" height="24" rx="2" fill="#94a3b8" stroke="#64748b" stroke-width="1.5"/>
        <rect x="${w / 2 - 18}" y="10" width="36" height="12" fill="#1e293b" rx="1"/>
        <rect x="${w / 2 - 36}" y="40" width="72" height="42" rx="3" fill="#181d24"/>
        <text x="${w / 2}" y="62" font-family="'JetBrains Mono', monospace" font-size="7.5" font-weight="bold" fill="#cbd5e1" text-anchor="middle">ST-LINK</text>
        <text x="${w / 2}" y="74" font-family="'JetBrains Mono', monospace" font-size="6" fill="#64748b" text-anchor="middle">V2-1 DEBUGGER</text>
        <line x1="8" y1="100" x2="${w - 8}" y2="100" stroke="#94a3b8" stroke-width="1.2" stroke-dasharray="4,4"/>
        <text x="${w / 2}" y="120" font-family="'Inter', sans-serif" font-size="12" fill="#1e293b" font-weight="bold" text-anchor="middle" letter-spacing="1">${name.toUpperCase()}</text>
        <text x="${w / 2}" y="134" font-family="'JetBrains Mono', monospace" font-size="7" fill="#64748b" text-anchor="middle">${partNumber} ${freqText}</text>
        <circle cx="155" cy="180" r="9" fill="#2563eb"/>
        <text x="155" y="198" font-family="'JetBrains Mono', monospace" font-size="6.5" font-weight="bold" fill="#1e293b" text-anchor="middle">B1 USER</text>
        <circle cx="285" cy="180" r="9" fill="#1e293b"/>
        <text x="285" y="198" font-family="'JetBrains Mono', monospace" font-size="6.5" font-weight="bold" fill="#1e293b" text-anchor="middle">B2 RESET</text>
        <g transform="translate(${w / 2 - 35}, 250)">
          <rect x="0" y="0" width="70" height="70" rx="4" fill="#181d24" stroke="#334155" stroke-width="1.5"/>
          <text x="35" y="32" font-family="'Inter', sans-serif" font-size="8.5" fill="#f8fafc" font-weight="bold" text-anchor="middle">STM32</text>
          <text x="35" y="46" font-family="'JetBrains Mono', monospace" font-size="6.5" fill="#38bdf8" text-anchor="middle">${partNumber.replace('STM32', '')}</text>
        </g>
        <rect x="33" y="150" width="34" height="380" rx="2" fill="#181a20" stroke="#334155"/>
        <text x="50" y="145" font-family="'JetBrains Mono', monospace" font-size="7.5" font-weight="bold" fill="#64748b" text-anchor="middle">CN7</text>
        <rect x="373" y="150" width="34" height="380" rx="2" fill="#181a20" stroke="#334155"/>
        <text x="390" y="145" font-family="'JetBrains Mono', monospace" font-size="7.5" font-weight="bold" fill="#64748b" text-anchor="middle">CN10</text>
        <rect x="93" y="170" width="14" height="160" rx="2" fill="#181a20" stroke="#334155"/>
        <text x="100" y="164" font-family="'JetBrains Mono', monospace" font-size="6.5" font-weight="bold" fill="#0369a1" text-anchor="middle">CN6</text>
        <rect x="93" y="350" width="14" height="120" rx="2" fill="#181a20" stroke="#334155"/>
        <text x="100" y="344" font-family="'JetBrains Mono', monospace" font-size="6.5" font-weight="bold" fill="#0369a1" text-anchor="middle">CN8</text>
        <rect x="333" y="150" width="14" height="200" rx="2" fill="#181a20" stroke="#334155"/>
        <text x="340" y="144" font-family="'JetBrains Mono', monospace" font-size="6.5" font-weight="bold" fill="#0369a1" text-anchor="middle">CN5</text>
        <rect x="333" y="370" width="14" height="160" rx="2" fill="#181a20" stroke="#334155"/>
        <text x="340" y="364" font-family="'JetBrains Mono', monospace" font-size="6.5" font-weight="bold" fill="#0369a1" text-anchor="middle">CN9</text>
        ${pins.map((p) => `
          <rect x="${p.x - 4.5}" y="${p.y - 4.5}" width="9" height="9" fill="#ca8a04" stroke="#000000" stroke-width="0.8" rx="1"/>
          <rect x="${p.x - 2}" y="${p.y - 2}" width="4" height="4" fill="#000000" rx="0.5"/>
        `).join('')}
        ${cn7Left.map((lbl, i) => `<text x="30" y="${160 + i * 20}" font-family="'JetBrains Mono', monospace" font-size="6.5" font-weight="bold" fill="#1e3a8a" text-anchor="end" dominant-baseline="central">${lbl}</text>`).join('')}
        ${cn10Right.map((lbl, i) => `<text x="410" y="${160 + i * 20}" font-family="'JetBrains Mono', monospace" font-size="6.5" font-weight="bold" fill="#1e3a8a" dominant-baseline="central">${lbl}</text>`).join('')}
        ${leftPwr.map((lbl, i) => `<text x="112" y="${180 + i * 20}" font-family="'JetBrains Mono', monospace" font-size="7" font-weight="bold" fill="#9d174d" dominant-baseline="central">${lbl}</text>`).join('')}
        ${leftAnalog.map((lbl, i) => `<text x="112" y="${360 + i * 20}" font-family="'JetBrains Mono', monospace" font-size="7" font-weight="bold" fill="#9d174d" dominant-baseline="central">${lbl}</text>`).join('')}
        ${rightDigHigh.map((lbl, i) => `<text x="328" y="${160 + i * 20}" font-family="'JetBrains Mono', monospace" font-size="7" font-weight="bold" fill="#9d174d" text-anchor="end" dominant-baseline="central">${lbl}</text>`).join('')}
        ${rightDigLow.map((lbl, i) => `<text x="328" y="${380 + i * 20}" font-family="'JetBrains Mono', monospace" font-size="7" font-weight="bold" fill="#9d174d" text-anchor="end" dominant-baseline="central">${lbl}</text>`).join('')}
      </g>
    `,
  };
}

function createResistorDefinition(
  id: string,
  labelText: string,
  band1: string,
  band2: string,
  band3: string
): CatalogItem {
  return {
    id,
    name: `Resistor (${labelText})`,
    category: 'discrete',
    partNumber: `1/4W ${labelText}`,
    desc: `Through-hole passive resistor (${labelText}) aligned to 20px graph grid.`,
    width: 140,
    height: 60,
    pins: [
      { id: 'r_p1', name: 'Lead 1', label: '1', type: 'PASSIVE', x: 20, y: 40 },
      { id: 'r_p2', name: 'Lead 2', label: '2', type: 'PASSIVE', x: 120, y: 40 },
    ],
    renderSVG: () => `
      <g>
        <line x1="20" y1="40" x2="40" y2="40" stroke="#cbd5e1" stroke-width="3" stroke-linecap="round"/>
        <line x1="100" y1="40" x2="120" y2="40" stroke="#cbd5e1" stroke-width="3" stroke-linecap="round"/>
        <rect x="40" y="26" width="60" height="28" rx="6" fill="#e2b170" stroke="#ca8a04" stroke-width="1.5"/>
        <rect x="48" y="26" width="5" height="28" fill="${band1}"/>
        <rect x="58" y="26" width="5" height="28" fill="${band2}"/>
        <rect x="68" y="26" width="5" height="28" fill="${band3}"/>
        <rect x="85" y="26" width="5" height="28" fill="#facc15"/>
        <text x="20" y="30" font-family="'JetBrains Mono', monospace" font-size="7" font-weight="bold" fill="#f8fafc" text-anchor="middle">1</text>
        <text x="120" y="30" font-family="'JetBrains Mono', monospace" font-size="7" font-weight="bold" fill="#f8fafc" text-anchor="middle">2</text>
        <text x="70" y="18" font-family="'JetBrains Mono', monospace" font-size="7.5" font-weight="bold" fill="#f8fafc" text-anchor="middle">${labelText}</text>
      </g>
    `,
  };
}
export const CATALOG: CatalogItem[] = [
  // 1. STM32 BLUEPILL (180x440, 20px pin grid)
  {
    id: 'stm32_bluepill',
    name: 'STM32 Blue Pill',
    category: 'mcu',
    partNumber: 'STM32F103C8T6',
    desc: '72MHz ARM Cortex-M3 microcontroller with 40 header pins aligned to 20px graph grid.',
    width: 180,
    height: 440,
    pins: (() => {
      const p: PinDefinition[] = [];
      const leftLabels = [
        'VB', 'C13', 'C14', 'C15', 'A0', 'A1', 'A2', 'A3', 'A4', 'A5',
        'A6', 'A7', 'B0', 'B1', 'B10', 'B11', 'R', '3.3', 'G', 'G',
      ];
      leftLabels.forEach((name, i) => {
        p.push({
          id: `bp_l_${i}`,
          name,
          label: name,
          type: name === 'G' ? 'GND' : name === '3.3' || name === 'VB' ? 'PWR' : 'GPIO',
          x: 20,
          y: 40 + i * 20,
          side: 'left',
        });
      });
      const rightLabels = [
        'B12', 'B13', 'B14', 'B15', 'A8', 'A9', 'A10', 'A11', 'A12', 'A15',
        'B3', 'B4', 'B5', 'B6', 'B7', 'B8', 'B9', '5V', 'G', '3.3',
      ];
      rightLabels.forEach((name, i) => {
        p.push({
          id: `bp_r_${i}`,
          name,
          label: name,
          type: name === 'G' ? 'GND' : name === '3.3' || name === '5V' ? 'PWR' : 'GPIO',
          x: 160,
          y: 40 + i * 20,
          side: 'right',
        });
      });
      return p;
    })(),
    renderSVG: () => `
      <g>
        <rect x="0" y="0" width="180" height="440" rx="8" fill="#1b3b6f" stroke="#25549c" stroke-width="2"/>
        <rect x="70" y="4" width="40" height="20" rx="2" fill="#cbd5e1" stroke="#64748b" stroke-width="1.5"/>
        <rect x="78" y="10" width="24" height="10" fill="#1e293b" rx="1"/>
        <rect x="71" y="42" width="10" height="14" rx="1" fill="#eab308" stroke="#a16207" stroke-width="1"/>
        <text x="76" y="64" font-family="'JetBrains Mono', monospace" font-size="7" fill="#cbd5e1" text-anchor="middle">B1</text>
        <text x="104" y="64" font-family="'JetBrains Mono', monospace" font-size="7" fill="#cbd5e1" text-anchor="middle">B0</text>
        <text x="90" y="150" font-family="'Inter', sans-serif" font-size="11" fill="#ffffff" font-weight="bold" text-anchor="middle" letter-spacing="1">BLUE PILL</text>
        <text x="90" y="164" font-family="'JetBrains Mono', monospace" font-size="6.5" fill="#93c5fd" text-anchor="middle">STM32F103C8 72 MHz</text>
        <g transform="translate(60, 200)">
          <rect x="0" y="0" width="60" height="60" rx="3" fill="#1e2430" stroke="#334155" stroke-width="1"/>
          <text x="30" y="28" font-family="'Inter', sans-serif" font-size="7.5" fill="#f8fafc" font-weight="bold" text-anchor="middle">STM32</text>
          <text x="30" y="40" font-family="'Inter', sans-serif" font-size="7.5" fill="#f8fafc" font-weight="bold" text-anchor="middle">F103</text>
        </g>
        <circle cx="65" cy="360" r="7" fill="#e2e8f0" stroke="#94a3b8" stroke-width="1.5"/>
        <circle cx="65" cy="360" r="4" fill="#ffffff"/>
        <text x="65" y="376" font-family="'JetBrains Mono', monospace" font-size="6" fill="#cbd5e1" text-anchor="middle">RESET</text>
        <g transform="translate(95, 354)">
          <rect x="0" y="0" width="34" height="10" rx="1" fill="#ca8a04"/>
          <text x="17" y="22" font-family="'JetBrains Mono', monospace" font-size="6.5" fill="#cbd5e1" text-anchor="middle">SWD</text>
        </g>
        ${(() => {
          const leftLabels = [
            'VB', 'C13', 'C14', 'C15', 'A0', 'A1', 'A2', 'A3', 'A4', 'A5',
            'A6', 'A7', 'B0', 'B1', 'B10', 'B11', 'R', '3.3', 'G', 'G',
          ];
          const rightLabels = [
            'B12', 'B13', 'B14', 'B15', 'A8', 'A9', 'A10', 'A11', 'A12', 'A15',
            'B3', 'B4', 'B5', 'B6', 'B7', 'B8', 'B9', '5V', 'G', '3.3',
          ];
          let s = '';
          leftLabels.forEach((lbl, i) => {
            s += `<text x="32" y="${43 + i * 20}" font-family="'JetBrains Mono', monospace" font-size="7.5" font-weight="bold" fill="#f8fafc">${lbl}</text>`;
          });
          rightLabels.forEach((lbl, i) => {
            s += `<text x="148" y="${43 + i * 20}" font-family="'JetBrains Mono', monospace" font-size="7.5" font-weight="bold" fill="#f8fafc" text-anchor="end">${lbl}</text>`;
          });
          return s;
        })()}
      </g>
    `,
  },

  // 2 & 3. NUCLEO BOARDS
  createNucleoDefinition('nucleo_401re', 'Nucleo F401RE', 'STM32F401RET6', '84 MHz'),
  createNucleoDefinition('nucleo_f410rb', 'Nucleo F410RB', 'STM32F410RBT6', '100 MHz'),

  // 4. WEMOS ESP8266 D1 MINI (180x220, 20px pin grid)
  {
    id: 'wemos_d1_mini',
    name: 'Wemos D1 Mini (ESP8266)',
    category: 'mcu',
    partNumber: 'ESP8266 / D1 Mini',
    desc: 'Compact Wi-Fi IoT development board aligned to 20px graph grid.',
    width: 180,
    height: 220,
    pins: (() => {
      const p: PinDefinition[] = [];
      const left = [
        { lbl: 'RST', full: 'RST' },
        { lbl: 'A0', full: 'A0 (ADC0)' },
        { lbl: 'D0', full: 'D0 (GPIO16)' },
        { lbl: 'D5', full: 'D5 (GPIO14/SCK)' },
        { lbl: 'D6', full: 'D6 (GPIO12/MISO)' },
        { lbl: 'D7', full: 'D7 (GPIO13/MOSI)' },
        { lbl: 'D8', full: 'D8 (GPIO15/CS)' },
        { lbl: '3V3', full: '3V3' },
      ];
      left.forEach((item, i) => {
        p.push({
          id: `wm_l_${i}`,
          name: item.full,
          label: item.lbl,
          type: item.lbl === '3V3' ? 'PWR' : 'GPIO',
          x: 20,
          y: 40 + i * 20,
          side: 'left',
        });
      });
      const right = [
        { lbl: 'TX', full: 'TX (GPIO1)' },
        { lbl: 'RX', full: 'RX (GPIO3)' },
        { lbl: 'D1', full: 'D1 (GPIO5/SCL)' },
        { lbl: 'D2', full: 'D2 (GPIO4/SDA)' },
        { lbl: 'D3', full: 'D3 (GPIO0)' },
        { lbl: 'D4', full: 'D4 (GPIO2)' },
        { lbl: 'G', full: 'G (GND)' },
        { lbl: '5V', full: '5V' },
      ];
      right.forEach((item, i) => {
        p.push({
          id: `wm_r_${i}`,
          name: item.full,
          label: item.lbl,
          type: item.lbl === 'G' ? 'GND' : item.lbl === '5V' ? 'PWR' : 'GPIO',
          x: 160,
          y: 40 + i * 20,
          side: 'right',
        });
      });
      return p;
    })(),
    renderSVG: () => `
      <g>
        <rect x="0" y="0" width="180" height="220" rx="8" fill="#1b3b6f" stroke="#25549c" stroke-width="2"/>
        <rect x="73" y="204" width="34" height="16" rx="2" fill="#cbd5e1" stroke="#64748b" stroke-width="1.5"/>
        <path d="M 50 14 h 80 v 6 h -70 v 6 h 70 v 6 h -80" fill="none" stroke="#eab308" stroke-width="2.2" stroke-linecap="round"/>
        <rect x="47" y="44" width="86" height="96" rx="3" fill="#cbd5e1" stroke="#94a3b8" stroke-width="1.5"/>
        <text x="90" y="94" font-family="'JetBrains Mono', monospace" font-size="9" font-weight="bold" fill="#334155" text-anchor="middle">ESP8266</text>
        <text x="90" y="108" font-family="'JetBrains Mono', monospace" font-size="7" fill="#64748b" text-anchor="middle">MOD 2.4GHz</text>
        <circle cx="40" cy="195" r="6" fill="#cbd5e1"/>
        <circle cx="40" cy="195" r="3.5" fill="#ffffff"/>
        <text x="40" y="210" font-family="'JetBrains Mono', monospace" font-size="6" font-weight="bold" fill="#cbd5e1" text-anchor="middle">RST</text>
        <text x="90" y="168" font-family="'Inter', sans-serif" font-size="9.5" fill="#ffffff" font-weight="bold" text-anchor="middle" letter-spacing="0.5">WEMOS D1 MINI</text>
        <text x="90" y="180" font-family="'JetBrains Mono', monospace" font-size="7" fill="#93c5fd" text-anchor="middle">ESP8266</text>
        ${(() => {
          const left = ['RST', 'A0', 'D0', 'D5', 'D6', 'D7', 'D8', '3V3'];
          const right = ['TX', 'RX', 'D1', 'D2', 'D3', 'D4', 'G', '5V'];
          let s = '';
          left.forEach((lbl, i) => {
            s += `<text x="32" y="${43 + i * 20}" font-family="'JetBrains Mono', monospace" font-size="7.5" font-weight="bold" fill="#f8fafc">${lbl}</text>`;
          });
          right.forEach((lbl, i) => {
            s += `<text x="148" y="${43 + i * 20}" font-family="'JetBrains Mono', monospace" font-size="7.5" font-weight="bold" fill="#f8fafc" text-anchor="end">${lbl}</text>`;
          });
          return s;
        })()}
      </g>
    `,
  },

  // 5. USB TO TTL CONVERTER (FTDI) (140x280, 20px pin grid)
  {
    id: 'usb_ttl_ftdi',
    name: 'USB to TTL (FTDI)',
    category: 'interface',
    partNumber: 'FT232RL',
    desc: 'USB to UART bridge module featuring FT232RL aligned to 20px graph grid.',
    width: 140,
    height: 280,
    pins: [
      { id: 'ftdi_dtr', name: 'DTR', label: 'DTR', type: 'CTRL', x: 20, y: 20 },
      { id: 'ftdi_rxd', name: 'RXD', label: 'RXD', type: 'UART', x: 40, y: 20 },
      { id: 'ftdi_txd', name: 'TXD', label: 'TXD', type: 'UART', x: 60, y: 20 },
      { id: 'ftdi_vcc', name: 'VCC', label: 'VCC', type: 'PWR', x: 80, y: 20 },
      { id: 'ftdi_cts', name: 'CTS', label: 'CTS', type: 'CTRL', x: 100, y: 20 },
      { id: 'ftdi_gnd', name: 'GND', label: 'GND', type: 'GND', x: 120, y: 20 },
    ],
    renderSVG: () => `
      <g>
        ${[20, 40, 60, 80, 100, 120]
          .map(
            (x) =>
              `<line x1="${x}" y1="0" x2="${x}" y2="26" stroke="#cbd5e1" stroke-width="3" stroke-linecap="round"/>`
          )
          .join('')}
        <rect x="10" y="18" width="120" height="14" rx="2" fill="#0f172a" stroke="#334155" stroke-width="1"/>
        <rect x="6" y="26" width="128" height="234" rx="4" fill="#b91c1c" stroke="#991b1b" stroke-width="2"/>
        <g transform="translate(28, 84)">
          <rect x="0" y="0" width="84" height="44" rx="2" fill="#181a20" stroke="#334155" stroke-width="1"/>
          <text x="42" y="21" font-family="'JetBrains Mono', monospace" font-size="7.5" fill="#f8fafc" font-weight="bold" text-anchor="middle">FT232RL</text>
          <text x="42" y="32" font-family="'JetBrains Mono', monospace" font-size="6" fill="#fca5a5" text-anchor="middle">USB-UART</text>
        </g>
        <rect x="38" y="212" width="64" height="48" rx="3" fill="#cbd5e1" stroke="#64748b" stroke-width="1.5"/>
        <text x="20" y="48" font-family="'JetBrains Mono', monospace" font-size="6" font-weight="bold" fill="#ffffff" text-anchor="middle">DTR</text>
        <text x="40" y="48" font-family="'JetBrains Mono', monospace" font-size="6" font-weight="bold" fill="#ffffff" text-anchor="middle">RXD</text>
        <text x="60" y="48" font-family="'JetBrains Mono', monospace" font-size="6" font-weight="bold" fill="#ffffff" text-anchor="middle">TXD</text>
        <text x="80" y="48" font-family="'JetBrains Mono', monospace" font-size="6" font-weight="bold" fill="#ffffff" text-anchor="middle">VCC</text>
        <text x="100" y="48" font-family="'JetBrains Mono', monospace" font-size="6" font-weight="bold" fill="#ffffff" text-anchor="middle">CTS</text>
        <text x="120" y="48" font-family="'JetBrains Mono', monospace" font-size="6" font-weight="bold" fill="#ffffff" text-anchor="middle">GND</text>
      </g>
    `,
  },

  // 6. 4-COLOR LEDS (80x140, 20px pin grid)
  ...(['red', 'green', 'blue', 'yellow'] as const).map((color): CatalogItem => {
    const colorConfig = {
      red: { fill: '#ef4444', border: '#b91c1c', name: 'Red' },
      green: { fill: '#22c55e', border: '#15803d', name: 'Green' },
      blue: { fill: '#3b82f6', border: '#1d4ed8', name: 'Blue' },
      yellow: { fill: '#eab308', border: '#a16207', name: 'Yellow' },
    }[color];

    return {
      id: `led_${color}`,
      name: `5mm ${colorConfig.name} LED`,
      category: 'discrete',
      partNumber: `5mm ${colorConfig.name}`,
      desc: `Optical LED with distinct LONGER Anode (+) leg and flat Cathode (-) edge aligned to 20px grid.`,
      width: 80,
      height: 140,
      pins: [
        { id: 'anode', name: 'Anode (+) Long', label: 'A(+)', type: 'PWR', x: 20, y: 120 },
        { id: 'cathode', name: 'Cathode (-) Short', label: 'C(-)', type: 'GND', x: 60, y: 100 },
      ],
      renderSVG: () => `
        <g>
          <line x1="20" y1="64" x2="20" y2="120" stroke="#cbd5e1" stroke-width="3" stroke-linecap="round"/>
          <text x="14" y="114" font-family="'JetBrains Mono', monospace" font-size="6.5" font-weight="bold" fill="#f8fafc" text-anchor="end">A(+)</text>
          <line x1="60" y1="64" x2="60" y2="100" stroke="#cbd5e1" stroke-width="3" stroke-linecap="round"/>
          <text x="66" y="96" font-family="'JetBrains Mono', monospace" font-size="6.5" font-weight="bold" fill="#f8fafc">C(-)</text>
          <path d="M 16 60 A 24 24 0 1 1 64 60 Z" fill="${colorConfig.fill}" stroke="${colorConfig.border}" stroke-width="2"/>
          <rect x="12" y="58" width="56" height="6" rx="2" fill="${colorConfig.border}"/>
          <circle cx="32" cy="35" r="6" fill="#ffffff" opacity="0.3"/>
          <text x="40" y="24" font-family="'JetBrains Mono', monospace" font-size="6.5" font-weight="bold" fill="#f8fafc" text-anchor="middle">${colorConfig.name.toUpperCase()}</text>
        </g>
      `,
    };
  }),

  // 7. RESISTORS OF 5 DIFFERENT OHM VALUES
  createResistorDefinition('resistor_220', '220Ω', '#dc2626', '#dc2626', '#78350f'),
  createResistorDefinition('resistor_330', '330Ω', '#f97316', '#f97316', '#78350f'),
  createResistorDefinition('resistor_1k', '1kΩ', '#78350f', '#000000', '#dc2626'),
  createResistorDefinition('resistor_4k7', '4.7kΩ', '#facc15', '#a855f7', '#dc2626'),
  createResistorDefinition('resistor_10k', '10kΩ', '#78350f', '#000000', '#f97316'),
  // 8. AT89S52 40-PIN DIP (220x440, 20px pin grid)
  {
    id: 'at89s52',
    name: 'AT89S52 (8051 MCU)',
    category: 'mcu',
    partNumber: 'AT89S52-24PU',
    desc: '40-pin Dual In-Line Package 8051 CMOS microcontroller aligned to 20px graph grid.',
    width: 220,
    height: 440,
    pins: (() => {
      const p: PinDefinition[] = [];
      const leftSignals = [
        'P1.0', 'P1.1', 'P1.2', 'P1.3', 'P1.4', 'P1.5', 'P1.6', 'P1.7',
        'RST', 'P3.0', 'P3.1', 'P3.2', 'P3.3', 'P3.4', 'P3.5',
        'P3.6', 'P3.7', 'XTAL2', 'XTAL1', 'GND',
      ];
      leftSignals.forEach((sig, i) => {
        p.push({
          id: `at_p_${i + 1}`,
          name: `Pin ${i + 1}: ${sig}`,
          label: `${i + 1}: ${sig}`,
          type: sig === 'GND' ? 'GND' : 'GPIO',
          x: 20,
          y: 40 + i * 20,
          side: 'left',
        });
      });

      const rightSignals = [
        'VCC', 'P0.0', 'P0.1', 'P0.2', 'P0.3', 'P0.4', 'P0.5', 'P0.6', 'P0.7',
        'EA/VPP', 'ALE/PROG', 'PSEN', 'P2.7', 'P2.6', 'P2.5', 'P2.4', 'P2.3', 'P2.2', 'P2.1', 'P2.0',
      ];
      rightSignals.forEach((sig, i) => {
        p.push({
          id: `at_p_${40 - i}`,
          name: `Pin ${40 - i}: ${sig}`,
          label: `${40 - i}: ${sig}`,
          type: sig === 'VCC' ? 'PWR' : 'GPIO',
          x: 200,
          y: 40 + i * 20,
          side: 'right',
        });
      });
      return p;
    })(),
    renderSVG: () => `
      <g>
        ${Array.from(
          { length: 20 },
          (_, i) => `
          <rect x="8" y="${36 + i * 20}" width="20" height="8" fill="#cbd5e1" stroke="#64748b" stroke-width="0.8"/>
          <rect x="192" y="${36 + i * 20}" width="20" height="8" fill="#cbd5e1" stroke="#64748b" stroke-width="0.8"/>
        `
        ).join('')}
        <rect x="28" y="16" width="164" height="416" rx="4" fill="#181a20" stroke="#2e3440" stroke-width="2"/>
        <path d="M 95 16 A 15 15 0 0 0 125 16 Z" fill="#0c0e14"/>
        <circle cx="42" cy="34" r="3" fill="#3b4252"/>
        <g transform="translate(110, 215)">
          <text x="0" y="0" font-family="'Inter', sans-serif" font-size="13" fill="#f8fafc" font-weight="bold" text-anchor="middle" letter-spacing="1">AT89S52</text>
          <text x="0" y="18" font-family="'JetBrains Mono', monospace" font-size="8" fill="#94a3b8" text-anchor="middle">24PU 8051</text>
          <text x="0" y="32" font-family="'JetBrains Mono', monospace" font-size="7" fill="#64748b" text-anchor="middle">ATMEL CORP</text>
        </g>
        ${(() => {
          const leftSignals = [
            'P1.0 (T2)', 'P1.1 (T2EX)', 'P1.2', 'P1.3', 'P1.4', 'P1.5 (MOSI)', 'P1.6 (MISO)', 'P1.7 (SCK)',
            'RST', 'P3.0 (RXD)', 'P3.1 (TXD)', 'P3.2 (INT0)', 'P3.3 (INT1)', 'P3.4 (T0)', 'P3.5 (T1)',
            'P3.6 (WR)', 'P3.7 (RD)', 'XTAL2', 'XTAL1', 'GND',
          ];
          const rightSignals = [
            'VCC', 'P0.0 (AD0)', 'P0.1 (AD1)', 'P0.2 (AD2)', 'P0.3 (AD3)', 'P0.4 (AD4)', 'P0.5 (AD5)', 'P0.6 (AD6)', 'P0.7 (AD7)',
            'EA/VPP', 'ALE/PROG', 'PSEN', 'P2.7 (A15)', 'P2.6 (A14)', 'P2.5 (A13)', 'P2.4 (A12)', 'P2.3 (A11)', 'P2.2 (A10)', 'P2.1 (A9)', 'P2.0 (A8)',
          ];
          let s = '';
          leftSignals.forEach((sig, i) => {
            const py = 40 + i * 20;
            s += `
              <text x="32" y="${py}" font-family="'JetBrains Mono', monospace" font-size="6.5" font-weight="bold" fill="#facc15" dominant-baseline="central">${i + 1}</text>
              <text x="42" y="${py}" font-family="'JetBrains Mono', monospace" font-size="6.5" font-weight="bold" fill="#f8fafc" dominant-baseline="central">${sig}</text>
            `;
          });
          rightSignals.forEach((sig, i) => {
            const py = 40 + i * 20;
            s += `
              <text x="178" y="${py}" font-family="'JetBrains Mono', monospace" font-size="6.5" font-weight="bold" fill="#f8fafc" text-anchor="end" dominant-baseline="central">${sig}</text>
              <text x="188" y="${py}" font-family="'JetBrains Mono', monospace" font-size="6.5" font-weight="bold" fill="#facc15" text-anchor="end" dominant-baseline="central">${40 - i}</text>
            `;
          });
          return s;
        })()}
      </g>
    `,
  },

  // 9. 16X2 LCD DISPLAY (380x220, 20px pin grid)
  {
    id: 'lcd16x2',
    name: '16x2 LCD Screen',
    category: 'sensor',
    partNumber: 'HD44780 / 1602A',
    desc: 'Alphanumeric liquid crystal display with 16 pins spaced at exact 20px graph intervals.',
    width: 380,
    height: 220,
    pins: (() => {
      const names = [
        'VSS', 'VDD', 'V0', 'RS', 'RW', 'E', 'D0', 'D1',
        'D2', 'D3', 'D4', 'D5', 'D6', 'D7', 'A', 'K',
      ];
      return names.map((name, i) => ({
        id: `lcd_${i}`,
        name: `${i + 1}: ${name}`,
        label: name,
        type:
          name === 'VDD' || name === 'A'
            ? 'PWR'
            : name === 'VSS' || name === 'K'
            ? 'GND'
            : 'SIGNAL',
        x: 40 + i * 20,
        y: 200,
      }));
    })(),
    renderSVG: () => `
      <g>
        <rect x="0" y="0" width="380" height="220" rx="6" fill="#1b4982" stroke="#2563eb" stroke-width="2"/>
        <rect x="25" y="25" width="330" height="135" rx="4" fill="#cbd5e1" stroke="#94a3b8" stroke-width="2"/>
        <rect x="36" y="36" width="308" height="113" rx="2" fill="#1d3d82"/>
        <text x="190" y="85" font-family="'JetBrains Mono', monospace" font-size="13" fill="#93c5fd" font-weight="bold" text-anchor="middle" letter-spacing="2">16x2 LCD DISPLAY</text>
        <text x="190" y="105" font-family="'JetBrains Mono', monospace" font-size="8.5" fill="#60a5fa" text-anchor="middle">HD44780 / 1602A</text>
        ${(() => {
          const names = [
            'VSS', 'VDD', 'V0', 'RS', 'RW', 'E', 'D0', 'D1',
            'D2', 'D3', 'D4', 'D5', 'D6', 'D7', 'A', 'K',
          ];
          let s = '';
          names.forEach((name, i) => {
            s += `
              <line x1="${40 + i * 20}" y1="190" x2="${40 + i * 20}" y2="215" stroke="#cbd5e1" stroke-width="2.5" stroke-linecap="round"/>
              <text x="${40 + i * 20}" y="184" font-family="'JetBrains Mono', monospace" font-size="6.5" font-weight="bold" fill="#f8fafc" text-anchor="middle">${name}</text>
            `;
          });
          return s;
        })()}
      </g>
    `,
  },
  // 10. 4X4 KEYPAD MATRIX (260x300, 20px pin grid)
  {
    id: 'matrix_keypad_4x4',
    name: '4x4 Matrix Keypad',
    category: 'interface',
    partNumber: '4x4 Matrix (R1-R4, C1-C4)',
    desc: '16-button matrix keypad with 8 shared row and column lines aligned to 20px graph grid.',
    width: 260,
    height: 300,
    pins: [
      { id: 'kp_r1', name: 'Row 1 (R1)', label: 'R1', type: 'SIGNAL', x: 220, y: 40 },
      { id: 'kp_r2', name: 'Row 2 (R2)', label: 'R2', type: 'SIGNAL', x: 220, y: 80 },
      { id: 'kp_r3', name: 'Row 3 (R3)', label: 'R3', type: 'SIGNAL', x: 220, y: 120 },
      { id: 'kp_r4', name: 'Row 4 (R4)', label: 'R4', type: 'SIGNAL', x: 220, y: 160 },
      { id: 'kp_c1', name: 'Col 1 (C1)', label: 'C1', type: 'SIGNAL', x: 40, y: 280 },
      { id: 'kp_c2', name: 'Col 2 (C2)', label: 'C2', type: 'SIGNAL', x: 80, y: 280 },
      { id: 'kp_c3', name: 'Col 3 (C3)', label: 'C3', type: 'SIGNAL', x: 120, y: 280 },
      { id: 'kp_c4', name: 'Col 4 (C4)', label: 'C4', type: 'SIGNAL', x: 160, y: 280 },
    ],
    renderSVG: () => `
      <g>
        <rect x="15" y="15" width="230" height="250" rx="10" fill="#181a20" stroke="#334155" stroke-width="2"/>
        ${[
          ['1', '2', '3', 'A'],
          ['4', '5', '6', 'B'],
          ['7', '8', '9', 'C'],
          ['*', '0', '#', 'D'],
        ]
          .flatMap((row, rIdx) =>
            row.map(
              (key, cIdx) => `
              <g transform="translate(${22 + cIdx * 40}, ${22 + rIdx * 40})">
                <rect width="34" height="34" rx="6" fill="#2a3040" stroke="#475569" stroke-width="1.5"/>
                <text x="17" y="22" font-family="'Inter', sans-serif" font-size="13" fill="${
                  ['A', 'B', 'C', 'D'].includes(key) ? '#f87171' : '#f8fafc'
                }" font-weight="bold" text-anchor="middle">${key}</text>
              </g>
            `
            )
          )
          .join('')}
        ${[40, 80, 120, 160]
          .map(
            (y, i) => `
            <line x1="205" y1="${y}" x2="220" y2="${y}" stroke="#cbd5e1" stroke-width="2"/>
            <text x="195" y="${y + 3}" font-family="'JetBrains Mono', monospace" font-size="8" font-weight="bold" fill="#38bdf8" text-anchor="end">R${
              i + 1
            }</text>
          `
          )
          .join('')}
        ${[40, 80, 120, 160]
          .map(
            (x, i) => `
            <line x1="${x}" y1="205" x2="${x}" y2="280" stroke="#cbd5e1" stroke-width="2"/>
            <text x="${x}" y="200" font-family="'JetBrains Mono', monospace" font-size="8" font-weight="bold" fill="#f87171" text-anchor="middle">C${
              i + 1
            }</text>
          `
          )
          .join('')}
        <text x="130" y="248" font-family="'JetBrains Mono', monospace" font-size="7" fill="#64748b" text-anchor="middle">4x4 MATRIX KEYPAD</text>
      </g>
    `,
  },

  // 11. DIGITAL STORAGE OSCILLOSCOPE (300x220, 20px pin grid)
  {
    id: 'digital_oscilloscope',
    name: 'Digital Oscilloscope',
    category: 'instrument',
    partNumber: 'DSO-100MHz 1GS/s',
    desc: 'Benchtop digital storage oscilloscope with CH1 Probe & GND aligned to 20px graph grid.',
    width: 300,
    height: 220,
    pins: [
      { id: 'ch1_probe', name: 'CH1 Probe Tip', label: 'PROBE', type: 'SIGNAL', x: 80, y: 200 },
      { id: 'ch1_gnd', name: 'GND Alligator Clip', label: 'GND', type: 'GND', x: 120, y: 200 },
    ],
    renderSVG: () => `
      <g>
        <rect x="0" y="10" width="300" height="175" rx="10" fill="#1e2430" stroke="#475569" stroke-width="2.5"/>
        <rect x="75" y="0" width="150" height="12" rx="4" fill="#334155" stroke="#475569"/>
        <rect x="15" y="24" width="180" height="115" rx="4" fill="#090d16" stroke="#000000" stroke-width="2"/>
        ${Array.from(
          { length: 9 },
          (_, i) =>
            `<line x1="${15 + (i + 1) * 18}" y1="24" x2="${
              15 + (i + 1) * 18
            }" y2="139" stroke="#1e3a5f" stroke-width="0.8" stroke-dasharray="2,2"/>`
        ).join('')}
        ${Array.from(
          { length: 7 },
          (_, i) =>
            `<line x1="15" y1="${24 + (i + 1) * 14.3}" x2="195" y2="${
              24 + (i + 1) * 14.3
            }" stroke="#1e3a5f" stroke-width="0.8" stroke-dasharray="2,2"/>`
        ).join('')}
        <path d="M 18 81 Q 36 40 54 81 T 90 81 T 126 81 T 162 81 T 192 81" fill="none" stroke="#facc15" stroke-width="2" stroke-linecap="round"/>
        <path d="M 18 115 H 45 V 95 H 75 V 115 H 105 V 95 H 135 V 115 H 165 V 95 H 192" fill="none" stroke="#38bdf8" stroke-width="1.5" stroke-opacity="0.85"/>
        <text x="20" y="36" font-family="'JetBrains Mono', monospace" font-size="7" fill="#facc15" font-weight="bold">CH1: 2.00V 1.00kHz</text>
        <text x="120" y="36" font-family="'JetBrains Mono', monospace" font-size="7" fill="#38bdf8" font-weight="bold">CH2: 5.00V</text>
        <text x="20" y="134" font-family="'JetBrains Mono', monospace" font-size="6.5" fill="#94a3b8">RUN | 500µs</text>
        <circle cx="245" cy="45" r="14" fill="#334155" stroke="#64748b" stroke-width="1.5"/>
        <line x1="245" y1="45" x2="252" y2="38" stroke="#f8fafc" stroke-width="2"/>
        <text x="245" y="67" font-family="'JetBrains Mono', monospace" font-size="6.5" fill="#cbd5e1" text-anchor="middle">VOLT/DIV</text>
        <circle cx="245" cy="95" r="14" fill="#334155" stroke="#64748b" stroke-width="1.5"/>
        <line x1="245" y1="95" x2="245" y2="85" stroke="#f8fafc" stroke-width="2"/>
        <text x="245" y="117" font-family="'JetBrains Mono', monospace" font-size="6.5" fill="#cbd5e1" text-anchor="middle">TIME/DIV</text>
        <rect x="210" y="132" width="32" height="12" rx="2" fill="#15803d"/>
        <text x="226" y="141" font-family="'JetBrains Mono', monospace" font-size="6" fill="#ffffff" font-weight="bold" text-anchor="middle">AUTO</text>
        <rect x="250" y="132" width="34" height="12" rx="2" fill="#b91c1c"/>
        <text x="267" y="141" font-family="'JetBrains Mono', monospace" font-size="6" fill="#ffffff" font-weight="bold" text-anchor="middle">STOP</text>
        <circle cx="80" cy="160" r="10" fill="#475569" stroke="#94a3b8" stroke-width="2"/>
        <circle cx="80" cy="160" r="4" fill="#facc15"/>
        <text x="80" y="177" font-family="'JetBrains Mono', monospace" font-size="6" fill="#cbd5e1" text-anchor="middle">CH1</text>
        <path d="M 80 170 Q 80 185 80 200" fill="none" stroke="#facc15" stroke-width="3" stroke-linecap="round"/>
        <path d="M 80 170 Q 100 182 120 200" fill="none" stroke="#475569" stroke-width="2.5" stroke-linecap="round"/>
        <rect x="73" y="188" width="14" height="18" rx="2" fill="#ca8a04"/>
        <text x="80" y="216" font-family="'JetBrains Mono', monospace" font-size="7" font-weight="bold" fill="#facc15" text-anchor="middle">PROBE</text>
        <rect x="113" y="188" width="14" height="18" rx="2" fill="#0f172a" stroke="#64748b"/>
        <text x="120" y="216" font-family="'JetBrains Mono', monospace" font-size="7" font-weight="bold" fill="#94a3b8" text-anchor="middle">GND</text>
      </g>
    `,
  },

  // 12. 7-SEGMENT DISPLAY (120x200, 20px pin grid)
  {
    id: 'seven_segment',
    name: '7-Segment Display',
    category: 'sensor',
    partNumber: '5161AS CC',
    desc: 'Single digit display with pins spaced at exact 20px graph grid intervals.',
    width: 120,
    height: 200,
    pins: [
      { id: 'seg_t_g', name: 'Pin 1: g', label: 'g', type: 'SIGNAL', x: 20, y: 20 },
      { id: 'seg_t_f', name: 'Pin 2: f', label: 'f', type: 'SIGNAL', x: 40, y: 20 },
      { id: 'seg_t_com1', name: 'Pin 3: com', label: 'com', type: 'GND', x: 60, y: 20 },
      { id: 'seg_t_a', name: 'Pin 4: a', label: 'a', type: 'SIGNAL', x: 80, y: 20 },
      { id: 'seg_t_b', name: 'Pin 5: b', label: 'b', type: 'SIGNAL', x: 100, y: 20 },
      { id: 'seg_b_e', name: 'Pin 10: e', label: 'e', type: 'SIGNAL', x: 20, y: 180 },
      { id: 'seg_b_d', name: 'Pin 9: d', label: 'd', type: 'SIGNAL', x: 40, y: 180 },
      { id: 'seg_b_com2', name: 'Pin 8: com', label: 'com', type: 'GND', x: 60, y: 180 },
      { id: 'seg_b_c', name: 'Pin 7: c', label: 'c', type: 'SIGNAL', x: 80, y: 180 },
      { id: 'seg_b_dp', name: 'Pin 6: dp', label: 'dp', type: 'SIGNAL', x: 100, y: 180 },
    ],
    renderSVG: () => `
      <g>
        ${[20, 40, 60, 80, 100]
          .map(
            (x) => `
            <line x1="${x}" y1="4" x2="${x}" y2="26" stroke="#cbd5e1" stroke-width="2.5" stroke-linecap="round"/>
            <line x1="${x}" y1="174" x2="${x}" y2="196" stroke="#cbd5e1" stroke-width="2.5" stroke-linecap="round"/>
          `
          )
          .join('')}
        <rect x="6" y="24" width="108" height="152" rx="4" fill="#262b36" stroke="#475569" stroke-width="2"/>
        <rect x="14" y="34" width="92" height="132" rx="2" fill="#3b4252"/>
        <text x="20" y="36" font-family="'JetBrains Mono', monospace" font-size="7.5" font-weight="bold" fill="#38bdf8" text-anchor="middle">g</text>
        <text x="40" y="36" font-family="'JetBrains Mono', monospace" font-size="7.5" font-weight="bold" fill="#38bdf8" text-anchor="middle">f</text>
        <text x="60" y="36" font-family="'JetBrains Mono', monospace" font-size="6" font-weight="bold" fill="#f87171" text-anchor="middle">com</text>
        <text x="80" y="36" font-family="'JetBrains Mono', monospace" font-size="7.5" font-weight="bold" fill="#38bdf8" text-anchor="middle">a</text>
        <text x="100" y="36" font-family="'JetBrains Mono', monospace" font-size="7.5" font-weight="bold" fill="#38bdf8" text-anchor="middle">b</text>
        <text x="20" y="168" font-family="'JetBrains Mono', monospace" font-size="7.5" font-weight="bold" fill="#38bdf8" text-anchor="middle">e</text>
        <text x="40" y="168" font-family="'JetBrains Mono', monospace" font-size="7.5" font-weight="bold" fill="#38bdf8" text-anchor="middle">d</text>
`,
        },
  // 12. 7-SEGMENT DISPLAY (120x200, 20px pin grid)
  {
    id: 'seven_segment',
    name: '7-Segment Display',
    category: 'sensor',
    partNumber: '5161AS CC',
    desc: 'Single digit display with pins spaced at exact 20px graph grid intervals.',
    width: 120,
    height: 200,
    pins: [
      { id: 'seg_t_g', name: 'Pin 1: g', label: 'g', type: 'SIGNAL', x: 20, y: 20 },
      { id: 'seg_t_f', name: 'Pin 2: f', label: 'f', type: 'SIGNAL', x: 40, y: 20 },
      { id: 'seg_t_com1', name: 'Pin 3: com', label: 'com', type: 'GND', x: 60, y: 20 },
      { id: 'seg_t_a', name: 'Pin 4: a', label: 'a', type: 'SIGNAL', x: 80, y: 20 },
      { id: 'seg_t_b', name: 'Pin 5: b', label: 'b', type: 'SIGNAL', x: 100, y: 20 },
      { id: 'seg_b_e', name: 'Pin 10: e', label: 'e', type: 'SIGNAL', x: 20, y: 180 },
      { id: 'seg_b_d', name: 'Pin 9: d', label: 'd', type: 'SIGNAL', x: 40, y: 180 },
      { id: 'seg_b_com2', name: 'Pin 8: com', label: 'com', type: 'GND', x: 60, y: 180 },
      { id: 'seg_b_c', name: 'Pin 7: c', label: 'c', type: 'SIGNAL', x: 80, y: 180 },
      { id: 'seg_b_dp', name: 'Pin 6: dp', label: 'dp', type: 'SIGNAL', x: 100, y: 180 },
    ],
    renderSVG: () => `
      <g>
        ${[20, 40, 60, 80, 100]
          .map(
            (x) => `
            <line x1="${x}" y1="4" x2="${x}" y2="26" stroke="#cbd5e1" stroke-width="2.5" stroke-linecap="round"/>
            <line x1="${x}" y1="174" x2="${x}" y2="196" stroke="#cbd5e1" stroke-width="2.5" stroke-linecap="round"/>
          `
          )
          .join('')}
        <rect x="6" y="24" width="108" height="152" rx="4" fill="#262b36" stroke="#475569" stroke-width="2"/>
        <rect x="14" y="34" width="92" height="132" rx="2" fill="#3b4252"/>
        <text x="20" y="36" font-family="'JetBrains Mono', monospace" font-size="7.5" font-weight="bold" fill="#38bdf8" text-anchor="middle">g</text>
        <text x="40" y="36" font-family="'JetBrains Mono', monospace" font-size="7.5" font-weight="bold" fill="#38bdf8" text-anchor="middle">f</text>
        <text x="60" y="36" font-family="'JetBrains Mono', monospace" font-size="6" font-weight="bold" fill="#f87171" text-anchor="middle">com</text>
        <text x="80" y="36" font-family="'JetBrains Mono', monospace" font-size="7.5" font-weight="bold" fill="#38bdf8" text-anchor="middle">a</text>
        <text x="100" y="36" font-family="'JetBrains Mono', monospace" font-size="7.5" font-weight="bold" fill="#38bdf8" text-anchor="middle">b</text>
        <text x="20" y="168" font-family="'JetBrains Mono', monospace" font-size="7.5" font-weight="bold" fill="#38bdf8" text-anchor="middle">e</text>
        <text x="40" y="168" font-family="'JetBrains Mono', monospace" font-size="7.5" font-weight="bold" fill="#38bdf8" text-anchor="middle">d</text>
        <text x="60" y="168" font-family="'JetBrains Mono', monospace" font-size="6" font-weight="bold" fill="#f87171" text-anchor="middle">com</text>
        <text x="80" y="168" font-family="'JetBrains Mono', monospace" font-size="7.5" font-weight="bold" fill="#38bdf8" text-anchor="middle">c</text>
        <text x="100" y="168" font-family="'JetBrains Mono', monospace" font-size="6.5" font-weight="bold" fill="#38bdf8" text-anchor="middle">dp</text>
        <g transform="translate(36, 48)" fill="#ef4444" opacity="0.85">
          <polygon points="5,0 40,0 35,6 10,6" />
          <polygon points="41,2 46,7 42,42 37,38" />
          <polygon points="42,46 46,80 41,85 37,49" />
          <polygon points="5,87 40,87 35,81 10,81" />
          <polygon points="4,85 -1,80 3,46 8,49" />
          <polygon points="3,42 -1,7 4,2 8,38" />
          <polygon points="8,44 37,44 35,48 10,48" />
          <circle cx="56" cy="85" r="4.5" />
        </g>
        <text x="90" y="150" font-family="'JetBrains Mono', monospace" font-size="7" fill="#cbd5e1" font-weight="bold">CC</text>
      </g>
    `,
  },

  // 13. STEPPER MOTOR 28BYJ-48 (240x300, 20px pin grid)
  {
    id: 'stepper_28byj48',
    name: '28BYJ-48 Stepper Motor',
    category: 'actuator',
    partNumber: '28BYJ-48 5V Stepper',
    desc: 'Industrial unipolar 5-wire stepper motor with terminals aligned to 20px graph grid.',
    width: 240,
    height: 300,
    pins: [
      { id: 'mot_p1', name: 'C1 (Blue)', label: 'C1', type: 'SIGNAL', x: 40, y: 280 },
      { id: 'mot_p2', name: 'C2 (Pink)', label: 'C2', type: 'SIGNAL', x: 80, y: 280 },
      { id: 'mot_p3', name: '+5V (Red)', label: '+5V', type: 'PWR', x: 120, y: 280 },
      { id: 'mot_p4', name: 'C3 (Orange)', label: 'C3', type: 'SIGNAL', x: 160, y: 280 },
      { id: 'mot_p5', name: 'C4 (Yellow)', label: 'C4', type: 'SIGNAL', x: 200, y: 280 },
    ],
    renderSVG: (_comp = {}, hiddenPins = new Set()) => {
      const termLabels = [
        { id: 'mot_p1', txt: 'C1', x: 40, col: '#60a5fa' },
        { id: 'mot_p2', txt: 'C2', x: 80, col: '#f472b6' },
        { id: 'mot_p3', txt: '+5V', x: 120, col: '#f87171' },
        { id: 'mot_p4', txt: 'C3', x: 160, col: '#fb923c' },
        { id: 'mot_p5', txt: 'C4', x: 200, col: '#facc15' },
      ];
      return `
        <g>
          <rect x="20" y="78" width="200" height="24" rx="12" fill="#64748b" stroke="#475569" stroke-width="2"/>
          <circle cx="34" cy="90" r="5" fill="#0f172a"/>
          <circle cx="206" cy="90" r="5" fill="#0f172a"/>
          <circle cx="120" cy="90" r="72" fill="#334155" stroke="#94a3b8" stroke-width="3"/>
          <circle cx="120" cy="90" r="58" fill="#1e293b" stroke="#475569" stroke-width="1.5"/>
          <circle cx="120" cy="72" r="24" fill="#475569" stroke="#94a3b8" stroke-width="2"/>
          <circle cx="120" cy="72" r="11" fill="#eab308" stroke="#ca8a04" stroke-width="1.5"/>
          <rect x="115" y="65" width="10" height="14" rx="1" fill="#fef08a" opacity="0.6"/>
          <text x="120" y="122" font-family="'Inter', sans-serif" font-size="10" font-weight="bold" fill="#f8fafc" text-anchor="middle">28BYJ-48</text>
          <text x="120" y="134" font-family="'JetBrains Mono', monospace" font-size="7" fill="#38bdf8" text-anchor="middle">5V DC STEPPER</text>
          <rect x="24" y="232" width="192" height="52" rx="6" fill="#0f172a" stroke="#475569" stroke-width="2"/>
          ${termLabels
            .map(
              (t) => `
              <line x1="${120 + (t.x - 120) * 0.4}" y1="162" x2="${t.x}" y2="232" stroke="${t.col}" stroke-width="4" stroke-linecap="round"/>
              ${!hiddenPins.has(t.id) ? `<text x="${t.x}" y="256" font-family="'JetBrains Mono', monospace" font-size="8.5" font-weight="bold" fill="${t.col}" text-anchor="middle">${t.txt}</text>` : ''}
            `
            )
            .join('')}
        </g>
      `;
    },
  },
  // 14. PUSHBUTTON (120x120, 20px pin grid)
  {
    id: 'pushbutton_tactile',
    name: 'Tactile Pushbutton',
    category: 'discrete',
    partNumber: '6x6mm SPST Tactile',
    desc: 'Momentary 4-terminal tactile switch with leads aligned to 20px graph grid.',
    width: 120,
    height: 120,
    pins: [
      { id: 'pb_1a', name: 'Pin 1A', label: '1A', type: 'SW', x: 20, y: 20 },
      { id: 'pb_1b', name: 'Pin 1B', label: '1B', type: 'SW', x: 20, y: 100 },
      { id: 'pb_2a', name: 'Pin 2A', label: '2A', type: 'SW', x: 100, y: 20 },
      { id: 'pb_2b', name: 'Pin 2B', label: '2B', type: 'SW', x: 100, y: 100 },
    ],
    renderSVG: () => `
      <g>
        <rect x="8" y="14" width="18" height="14" rx="1" fill="#cbd5e1" stroke="#64748b"/>
        <rect x="8" y="92" width="18" height="14" rx="1" fill="#cbd5e1" stroke="#64748b"/>
        <rect x="94" y="14" width="18" height="14" rx="1" fill="#cbd5e1" stroke="#64748b"/>
        <rect x="94" y="92" width="18" height="14" rx="1" fill="#cbd5e1" stroke="#64748b"/>
        <rect x="22" y="14" width="76" height="92" rx="6" fill="#2a3040" stroke="#475569" stroke-width="2"/>
        <rect x="26" y="18" width="68" height="84" rx="4" fill="#1e2430"/>
        <circle cx="32" cy="24" r="2.5" fill="#94a3b8"/>
        <circle cx="88" cy="24" r="2.5" fill="#94a3b8"/>
        <circle cx="32" cy="96" r="2.5" fill="#94a3b8"/>
        <circle cx="88" cy="96" r="2.5" fill="#94a3b8"/>
        <circle cx="60" cy="60" r="22" fill="#334155" stroke="#64748b" stroke-width="1.5"/>
        <circle cx="60" cy="60" r="15" fill="#e2e8f0"/>
        <circle cx="60" cy="60" r="11" fill="#f8fafc"/>
        <text x="38" y="34" font-family="'JetBrains Mono', monospace" font-size="7.5" font-weight="bold" fill="#f8fafc">1A</text>
        <text x="38" y="94" font-family="'JetBrains Mono', monospace" font-size="7.5" font-weight="bold" fill="#f8fafc">1B</text>
        <text x="82" y="34" font-family="'JetBrains Mono', monospace" font-size="7.5" font-weight="bold" fill="#f8fafc" text-anchor="end">2A</text>
        <text x="82" y="94" font-family="'JetBrains Mono', monospace" font-size="7.5" font-weight="bold" fill="#f8fafc" text-anchor="end">2B</text>
      </g>
    `,
  },

  // 15. BME280 SENSOR MODULE (160x180, 20px pin grid)
  {
    id: 'bme280_sensor',
    name: 'BME280 Sensor',
    category: 'sensor',
    partNumber: 'GY-BME280 I2C/SPI',
    desc: 'Barometric pressure, humidity, and temperature breakout board aligned to 20px graph grid.',
    width: 160,
    height: 180,
    pins: [
      { id: 'bme_vcc', name: 'VCC (3.3V)', label: 'VCC', type: 'PWR', x: 140, y: 40, side: 'right' },
      { id: 'bme_gnd', name: 'GND (Ground)', label: 'GND', type: 'GND', x: 140, y: 60, side: 'right' },
      { id: 'bme_scl', name: 'SCL (Serial Clock)', label: 'SCL', type: 'CLOCK', x: 140, y: 80, side: 'right' },
      { id: 'bme_sda', name: 'SDA (Serial Data)', label: 'SDA', type: 'DATA', x: 140, y: 100, side: 'right' },
      { id: 'bme_csb', name: 'CSB (Chip Select)', label: 'CSB', type: 'CTRL', x: 140, y: 120, side: 'right' },
      { id: 'bme_sdo', name: 'SDO (Serial Data Out)', label: 'SDO', type: 'DATA', x: 140, y: 140, side: 'right' },
    ],
    renderSVG: (_comp = {}, hiddenPins = new Set()) => {
      const pinRows = [
        { id: 'bme_vcc', txt: 'VCC', y: 40 },
        { id: 'bme_gnd', txt: 'GND', y: 60 },
        { id: 'bme_scl', txt: 'SCL', y: 80 },
        { id: 'bme_sda', txt: 'SDA', y: 100 },
        { id: 'bme_csb', txt: 'CSB', y: 120 },
        { id: 'bme_sdo', txt: 'SDO', y: 140 },
      ];
      return `
        <g>
          <rect x="8" y="10" width="144" height="160" rx="6" fill="#581c87" stroke="#7e22ce" stroke-width="2"/>
          <circle cx="34" cy="36" r="14" fill="#d4af37" stroke="#92400e" stroke-width="1.5"/>
          <circle cx="34" cy="36" r="7" fill="#0f172a"/>
          <circle cx="34" cy="144" r="14" fill="#d4af37" stroke="#92400e" stroke-width="1.5"/>
          <circle cx="34" cy="144" r="7" fill="#0f172a"/>
          <rect x="22" y="72" width="24" height="24" rx="2" fill="#cbd5e1" stroke="#64748b" stroke-width="1.5"/>
          <circle cx="39" cy="79" r="2" fill="#1e293b"/>
          <text x="34" y="110" font-family="'JetBrains Mono', monospace" font-size="8" font-weight="bold" fill="#f3e8ff" text-anchor="middle">GY-BM</text>
          <text x="34" y="120" font-family="'JetBrains Mono', monospace" font-size="8" font-weight="bold" fill="#f3e8ff" text-anchor="middle">ME/PM</text>
          <text x="34" y="130" font-family="'JetBrains Mono', monospace" font-size="8" font-weight="bold" fill="#f3e8ff" text-anchor="middle">280</text>
          ${pinRows
            .map(
              (p) => `
              <circle cx="140" cy="${p.y}" r="5.5" fill="#eab308" stroke="#854d0e" stroke-width="1"/>
              ${!hiddenPins.has(p.id) ? `<text x="128" y="${p.y + 3}" font-family="'JetBrains Mono', monospace" font-size="9" font-weight="bold" fill="#ffffff" text-anchor="end">${p.txt}</text>` : ''}
            `
            )
            .join('')}
        </g>
      `;
    },
  },
];
