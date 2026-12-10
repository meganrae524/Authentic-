// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Small line icons (one consistent stroke style) so menus don't rely on emoji.
import Svg, { Circle, Path, Rect } from 'react-native-svg';

type P = { size?: number; color: string; stroke?: number };

const base = (size: number) => ({ width: size, height: size, viewBox: '0 0 24 24', fill: 'none' as const });

export const PlusIcon = ({ size = 20, color, stroke = 2 }: P) => (
  <Svg {...base(size)}><Path d="M12 5v14M5 12h14" stroke={color} strokeWidth={stroke} strokeLinecap="round" /></Svg>
);

export const CameraIcon = ({ size = 26, color, stroke = 1.7 }: P) => (
  <Svg {...base(size)}>
    <Path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.6l1.3-1.8c.3-.4.7-.7 1.2-.7h2.8c.5 0 .9.3 1.2.7L15.9 6h1.6A2.5 2.5 0 0 1 20 8.5v8a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5z" stroke={color} strokeWidth={stroke} strokeLinejoin="round" />
    <Circle cx={12} cy={12.4} r={3.4} stroke={color} strokeWidth={stroke} />
  </Svg>
);

export const PhotosIcon = ({ size = 26, color, stroke = 1.7 }: P) => (
  <Svg {...base(size)}>
    <Rect x={3.5} y={4.5} width={17} height={15} rx={3} stroke={color} strokeWidth={stroke} />
    <Circle cx={9} cy={9.5} r={1.7} stroke={color} strokeWidth={stroke} />
    <Path d="M4 17l4.6-4.4a1.5 1.5 0 0 1 2 0L14 16m-1.5-1.5 2.3-2.2a1.5 1.5 0 0 1 2 0L20 15.4" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

export const FileIcon = ({ size = 26, color, stroke = 1.7 }: P) => (
  <Svg {...base(size)}>
    <Path d="M7 3.5h6.5L18.5 8.5V18a2.5 2.5 0 0 1-2.5 2.5H7A2.5 2.5 0 0 1 4.5 18V6A2.5 2.5 0 0 1 7 3.5z" stroke={color} strokeWidth={stroke} strokeLinejoin="round" />
    <Path d="M13.5 3.5V8a.5.5 0 0 0 .5.5h4.5M8.5 13h7M8.5 16.5h5" stroke={color} strokeWidth={stroke} strokeLinecap="round" />
  </Svg>
);

export const ClipboardIcon = ({ size = 22, color, stroke = 1.7 }: P) => (
  <Svg {...base(size)}>
    <Rect x={5} y={5} width={14} height={16} rx={2.5} stroke={color} strokeWidth={stroke} />
    <Rect x={8.5} y={3} width={7} height={4} rx={1.3} stroke={color} strokeWidth={stroke} />
    <Path d="M8.5 12h7M8.5 15.5h4.5" stroke={color} strokeWidth={stroke} strokeLinecap="round" />
  </Svg>
);

export const ScanIcon = ({ size = 22, color, stroke = 1.7 }: P) => (
  <Svg {...base(size)}>
    <Path d="M4 8V6.5A2.5 2.5 0 0 1 6.5 4H8M16 4h1.5A2.5 2.5 0 0 1 20 6.5V8M20 16v1.5a2.5 2.5 0 0 1-2.5 2.5H16M8 20H6.5A2.5 2.5 0 0 1 4 17.5V16M7.5 12h9" stroke={color} strokeWidth={stroke} strokeLinecap="round" />
  </Svg>
);

export const MicIcon = ({ size = 22, color, stroke = 1.7 }: P) => (
  <Svg {...base(size)}>
    <Rect x={9} y={3.5} width={6} height={11} rx={3} stroke={color} strokeWidth={stroke} />
    <Path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5" stroke={color} strokeWidth={stroke} strokeLinecap="round" />
  </Svg>
);

export const CopyIcon = ({ size = 15, color, stroke = 1.8 }: P) => (
  <Svg {...base(size)}>
    <Rect x={8.5} y={8.5} width={11.5} height={11.5} rx={2.5} stroke={color} strokeWidth={stroke} />
    <Path d="M15.5 8.5V6.5A2.5 2.5 0 0 0 13 4H6.5A2.5 2.5 0 0 0 4 6.5V13a2.5 2.5 0 0 0 2.5 2.5h2" stroke={color} strokeWidth={stroke} strokeLinecap="round" />
  </Svg>
);

export const CheckIcon = ({ size = 15, color, stroke = 2 }: P) => (
  <Svg {...base(size)}><Path d="M5 12.5l4.5 4.5L19 7.5" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" /></Svg>
);

export const SelectIcon = ({ size = 15, color, stroke = 1.8 }: P) => (
  <Svg {...base(size)}>
    <Path d="M5 7h10M5 12h14M5 17h8" stroke={color} strokeWidth={stroke} strokeLinecap="round" />
    <Path d="M17.5 14.5v6" stroke={color} strokeWidth={stroke} strokeLinecap="round" />
  </Svg>
);

export const FlagIcon = ({ size = 15, color, stroke = 1.8 }: P) => (
  <Svg {...base(size)}>
    <Path d="M6 21V4m0 1h10.5l-2 3.5 2 3.5H6" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

export const ChevronIcon = ({ size = 16, color, stroke = 1.8 }: P) => (
  <Svg {...base(size)}><Path d="M9 6l6 6-6 6" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" /></Svg>
);
