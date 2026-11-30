// The Moon printed on paper, same props as MoonCanvas.
// Renders into a small offscreen surface, then upscales it with nearest-neighbour.
// With `grid` the number and size of the dots come from the UI thread every frame (the gliding Moon of
// MoonStage): no React render is needed when they change, so the dots never jump between sizes.
import { useMemo } from 'react';
import { PixelRatio, StyleSheet } from 'react-native';
import { Canvas, FilterMode, Image, MipmapMode, Skia, TileMode, useImage, type SkSurface } from '@shopify/react-native-skia';
import { useDerivedValue, useSharedValue, type SharedValue } from 'react-native-reanimated';
import type { MoonProps } from './MoonCanvas';
import { MOON_PRINT_SKSL } from './moonPrintShader';
import { useMoonPose } from './useMoonPose';

const effect = Skia.RuntimeEffect.Make(MOON_PRINT_SKSL)!;
const names = Array.from({ length: effect.getUniformCount() }, (_, i) => effect.getUniformName(i));
const nearest = { filter: FilterMode.Nearest, mipmap: MipmapMode.None };

const DOT = 1.34; // points
const CLEAR = Skia.Color('transparent');
export const GRID_MAX = 400; // most dots across in grid mode

// n dots across a square of `size` points, each dot d points
export type Grid = { n: number; d: number; size: number };

type Props = MoonProps & { dot?: number; grid?: SharedValue<Grid> };

// dot: size of one printed dot in points (default 1.34); at least one device pixel
export function MoonPrintCanvas({ sun, width, height, lowQuality = false, dot = DOT, grid, ...rest }: Props) {
  const packImage = useImage(require('../../assets/moon/moon-pack-low.jpg'));
  const normalImage = useImage(require('../../assets/moon/moon-normal-low.jpg'));
  const moonPose = useMoonPose(rest);
  const surface = useSharedValue<SkSurface | null>(null);

  // whole device pixels per printed dot, so every dot is equally large
  const size = Math.max(1 / PixelRatio.get(), PixelRatio.roundToNearestPixel(lowQuality ? dot * 1.5 : dot));
  const w = Math.ceil(width / size);
  const h = Math.ceil(height / size);

  const maps = useMemo(() => {
    if (!packImage || !normalImage) return null;
    return [packImage, normalImage].map((m) => m.makeShaderOptions(TileMode.Clamp, TileMode.Clamp, FilterMode.Linear, MipmapMode.None));
  }, [packImage, normalImage]);
  const atlasW = packImage?.width() ?? 1;
  const atlasH = packImage?.height() ?? 1;

  const frame = useDerivedValue(() => {
    if (!maps) return null;
    const g = grid?.value;
    const gw = g ? Math.max(1, Math.min(GRID_MAX, g.n)) : w;
    const gh = g ? gw : h;
    const sw = g ? GRID_MAX : w; // grid mode: one surface, drawn into its corner
    const sh = g ? GRID_MAX : h;
    let target = surface.value;
    if (!target || target.width() !== sw || target.height() !== sh) {
      target = Skia.Surface.MakeOffscreen(sw, sh);
      if (!target) return null;
      surface.value = target;
    }
    const values: Record<string, number | number[]> = {
      uRes: [gw, gh],
      uAtlas: [atlasW, atlasH],
      uRadius: 0.94,
      uSun: sun,
      uShine: 0.2 + 0.4 * (0.5 - 0.5 * sun[2]),
      uDither: 0,
      uCell: 1,
      uShadows: lowQuality ? 0 : 1,
      uContrast: 1.5,
      uLines: 1,
      ...moonPose.value,
    };
    const flat: number[] = [];
    for (let i = 0; i < names.length; i++) {
      const v = values[names[i]];
      if (typeof v === 'number') flat.push(v);
      else for (let k = 0; k < v.length; k++) flat.push(v[k]);
    }
    const paint = Skia.Paint();
    paint.setShader(effect.makeShaderWithChildren(flat, maps));
    const canvas = target.getCanvas();
    canvas.clear(CLEAR);
    if (g) canvas.drawRect(Skia.XYWHRect(0, 0, gw, gh), paint);
    else canvas.drawPaint(paint);
    target.flush();
    return g ? target.makeImageSnapshot(Skia.XYWHRect(0, 0, gw, gh)) : target.makeImageSnapshot();
  });

  // where the dots go: grid mode centres n dots of d points in the square
  const box = useDerivedValue(() => {
    const g = grid?.value;
    if (!g) return { x: (width - w * size) / 2, y: (height - h * size) / 2, w: w * size, h: h * size };
    const drawn = Math.min(GRID_MAX, g.n) * g.d;
    return { x: (g.size - drawn) / 2, y: (g.size - drawn) / 2, w: drawn, h: drawn };
  });
  const bx = useDerivedValue(() => box.value.x);
  const by = useDerivedValue(() => box.value.y);
  const bw = useDerivedValue(() => box.value.w);
  const bh = useDerivedValue(() => box.value.h);

  if (!maps) return null;
  return (
    <Canvas style={styles.fill}>
      <Image image={frame} x={bx} y={by} width={bw} height={bh} fit="fill" sampling={nearest} />
    </Canvas>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
