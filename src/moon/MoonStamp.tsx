// A small still print of the Moon on a given night, cut from the same shader as the big one.
// Rendered once into an image, so a page full of them costs nothing per frame.
import { useMemo } from 'react';
import { PixelRatio, StyleSheet, View } from 'react-native';
import { Canvas, FilterMode, Image, MipmapMode, Skia, TileMode, useImage, type SkImage } from '@shopify/react-native-skia';
import { FACES, pose } from './moonAnim';
import { MOON_PRINT_SKSL } from './moonPrintShader';

const effect = Skia.RuntimeEffect.Make(MOON_PRINT_SKSL)!;
const names = Array.from({ length: effect.getUniformCount() }, (_, i) => effect.getUniformName(i));
const nearest = { filter: FilterMode.Nearest, mipmap: MipmapMode.None };
const DOTS = 290; // dots across, as on the big Moon: a small print is as fine as a large one

type Props = { sun: [number, number, number]; turn: [number, number, number]; size: number };

function useMaps() {
  const pack = useImage(require('../../assets/moon/moon-pack-low.jpg'));
  const normal = useImage(require('../../assets/moon/moon-normal-low.jpg'));
  return pack && normal ? { pack, normal } : null;
}

function render(maps: { pack: SkImage; normal: SkImage }, sun: Props['sun'], turn: Props['turn'], dots: number): SkImage | null {
  const surface = Skia.Surface.MakeOffscreen(dots, dots);
  if (!surface) return null;
  const values: Record<string, number | number[]> = {
    uRes: [dots, dots],
    uAtlas: [maps.pack.width(), maps.pack.height()],
    uRadius: 0.94,
    uSun: sun,
    uShine: 0.2 + 0.4 * (0.5 - 0.5 * sun[2]),
    uDither: 0,
    uCell: 1,
    uShadows: 1,
    uContrast: 1.5,
    uLines: 1,
    ...pose({ time: 0, face: FACES.calm, jaw: 0, gaze: [0, 0], turn, still: true }),
  };
  const flat: number[] = [];
  for (const name of names) {
    const v = values[name];
    if (typeof v === 'number') flat.push(v);
    else flat.push(...v);
  }
  const children = [maps.pack, maps.normal].map((m) => m.makeShaderOptions(TileMode.Clamp, TileMode.Clamp, FilterMode.Linear, MipmapMode.None));
  const paint = Skia.Paint();
  paint.setShader(effect.makeShaderWithChildren(flat, children));
  surface.getCanvas().clear(Skia.Color('transparent'));
  surface.getCanvas().drawPaint(paint);
  surface.flush();
  return surface.makeImageSnapshot().makeNonTextureImage(); // drawable in another canvas
}

export function MoonStamp({ sun, turn, size }: Props) {
  const maps = useMaps();
  const dot = Math.max(1 / PixelRatio.get(), PixelRatio.roundToNearestPixel(size / DOTS));
  const dots = Math.ceil(size / dot);
  const image = useMemo(() => (maps ? render(maps, sun, turn, dots) : null), [maps, sun, turn, dots]); // keep sun and turn stable

  return (
    <View style={{ width: size, height: size }} accessible={false}>
      {image && (
        <Canvas style={styles.fill}>
          <Image image={image} x={0} y={0} width={dots * dot} height={dots * dot} fit="fill" sampling={nearest} />
        </Canvas>
      )}
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
