// The Moon printed on paper, same props as MoonCanvas.
// Renders into a small offscreen surface, then upscales it with nearest-neighbour.
// useMoonFrame renders without showing: MoonStage renders once and shows the same picture in several places.
// The number of dots comes from a shared value, so it can change every frame without a React render.
import { useEffect, useMemo } from 'react';
import { PixelRatio, StyleSheet } from 'react-native';
import { Canvas, FilterMode, Image, MipmapMode, Skia, TileMode, useImage, type SkImage, type SkSurface } from '@shopify/react-native-skia';
import { useDerivedValue, useSharedValue, type SharedValue } from 'react-native-reanimated';
import type { MoonProps } from './MoonCanvas';
import { MOON_PRINT_SKSL } from './moonPrintShader';
import { useMoonPose, type PoseProps } from './useMoonPose';

const effect = Skia.RuntimeEffect.Make(MOON_PRINT_SKSL)!;
const names = Array.from({ length: effect.getUniformCount() }, (_, i) => effect.getUniformName(i));
export const nearest = { filter: FilterMode.Nearest, mipmap: MipmapMode.None };

const DOT = 1.34; // points
const CLEAR = Skia.Color('transparent');
export const GRID_MAX = 400; // most dots across

type FrameProps = PoseProps & { sun: [number, number, number]; lowQuality?: boolean; dots: SharedValue<number> };

// The printed Moon as an image of dots x dots, rendered every frame on the UI thread.
export function useMoonFrame({ sun, lowQuality = false, dots, ...rest }: FrameProps): SharedValue<SkImage | null> {
  const packImage = useImage(require('../../assets/moon/moon-pack-low.jpg'));
  const normalImage = useImage(require('../../assets/moon/moon-normal-low.jpg'));
  const moonPose = useMoonPose(rest);
  const surface = useSharedValue<SkSurface | null>(null);

  const maps = useMemo(() => {
    if (!packImage || !normalImage) return null;
    return [packImage, normalImage].map((m) => m.makeShaderOptions(TileMode.Clamp, TileMode.Clamp, FilterMode.Linear, MipmapMode.None));
  }, [packImage, normalImage]);
  const atlasW = packImage?.width() ?? 1;
  const atlasH = packImage?.height() ?? 1;

  return useDerivedValue(() => {
    if (!maps) return null;
    const n = Math.max(1, Math.min(GRID_MAX, Math.round(dots.value)));
    let target = surface.value;
    if (!target) {
      target = Skia.Surface.MakeOffscreen(GRID_MAX, GRID_MAX); // one surface; each frame uses its top left corner
      if (!target) return null;
      surface.value = target;
    }
    const values: Record<string, number | number[]> = {
      uRes: [n, n],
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
    canvas.drawRect(Skia.XYWHRect(0, 0, n, n), paint);
    target.flush();
    return target.makeImageSnapshot(Skia.XYWHRect(0, 0, n, n));
  });
}

// dot: size of one printed dot in points (default 1.34); at least one device pixel
export function MoonPrintCanvas({ width, height, lowQuality = false, dot = DOT, ...rest }: MoonProps & { dot?: number }) {
  // whole device pixels per printed dot, so every dot is equally large
  const size = Math.max(1 / PixelRatio.get(), PixelRatio.roundToNearestPixel(lowQuality ? dot * 1.5 : dot));
  const n = Math.min(GRID_MAX, Math.ceil(Math.min(width, height) / size));
  const dots = useSharedValue(n);
  useEffect(() => {
    dots.value = n;
  }, [dots, n]);
  const frame = useMoonFrame({ ...rest, lowQuality, dots });

  return (
    <Canvas style={styles.fill}>
      <Image image={frame} x={(width - n * size) / 2} y={(height - n * size) / 2} width={n * size} height={n * size} fit="fill" sampling={nearest} />
    </Canvas>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
