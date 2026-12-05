// A small still print of the Moon on a given night, cut from the same shader as the big one.
// Rendered once, encoded as a PNG and kept, then shown as a plain image: a page or a ring full of
// them costs no drawing surfaces and nothing per frame.
import { useMemo } from 'react';
import { Image as Picture, PixelRatio, View } from 'react-native';
import { FilterMode, ImageFormat, MipmapMode, Skia, TileMode, useImage, type SkImage } from '@shopify/react-native-skia';
import { FACES, pose } from './moonAnim';
import { MOON_PRINT_SKSL } from './moonPrintShader';

const effect = Skia.RuntimeEffect.Make(MOON_PRINT_SKSL)!;
const names = Array.from({ length: effect.getUniformCount() }, (_, i) => effect.getUniformName(i));
const DOTS = 290; // dots across, as on the big Moon: a small print is as fine as a large one

type Props = { sun: [number, number, number]; turn: [number, number, number]; size: number };

function useMaps() {
  const pack = useImage(require('../../assets/moon/moon-pack-low.jpg'));
  const normal = useImage(require('../../assets/moon/moon-normal-low.jpg'));
  return pack && normal ? { pack, normal } : null;
}

const made = new Map<string, string>(); // stamp -> PNG data URI, newest last
const KEEP = 240;

function render(maps: { pack: SkImage; normal: SkImage }, sun: Props['sun'], turn: Props['turn'], dots: number): string | null {
  const key = `${sun.map((v) => v.toFixed(3))}|${turn.map((v) => v.toFixed(3))}|${dots}`;
  const known = made.get(key);
  if (known) return known;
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
  const uri = `data:image/png;base64,${surface.makeImageSnapshot().encodeToBase64(ImageFormat.PNG, 100)}`;
  made.set(key, uri);
  if (made.size > KEEP) made.delete(made.keys().next().value as string);
  return uri;
}

export function MoonStamp({ sun, turn, size }: Props) {
  const maps = useMaps();
  const dot = Math.max(1 / PixelRatio.get(), PixelRatio.roundToNearestPixel(size / DOTS));
  const dots = Math.ceil(size / dot);
  const uri = useMemo(() => (maps ? render(maps, sun, turn, dots) : null), [maps, sun, turn, dots]); // keep sun and turn stable

  return (
    <View style={{ width: size, height: size }} accessible={false}>
      {uri && <Picture source={{ uri }} style={{ width: dots * dot, height: dots * dot }} resizeMode="stretch" fadeDuration={0} />}
    </View>
  );
}
