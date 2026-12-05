# Noctuary: app plan

Working title. Read this before every task. Background and alternatives are in `PROJECT-PLAN.md`, one folder up; if they disagree, this file wins.

**Status:** first version approved 23 November 2026. The direction "a Moon you keep for a month" (creature, errands, journal) and its modern look (`moodboard/v2/`) were approved on 5 December 2026. The AR catch ("find him", `moodboard/ar/`) and finding him "under the world" were approved the same day. All build steps (1 to 10) are built on branch `lunar-month` and tested in the browser (81 flow checks) and by unit tests; the AR aim is tested in a simulation of a hand-held phone. Waiting for: the SQL (`supabase/lunar-month.sql`) and `speak` version 10 on the server, and a try on the phone outdoors.

## Who and when

- **Who:** someone curious about the Moon who enjoys ritual and symbolism, but is not an astronomer.
- **When and where:** at night, in bed or outside looking up, for one to three minutes a night, one hand free, eyes used to the dark.
- **Now:** moon-phase apps give numbers without wonder; astrology apps give wonder without the real sky; journal apps give a blank page without a reason to write. Noctuary joins them: the character *is* the data, and it asks something small of you each night.

## Core task

> Keep company with tonight's real Moon: meet it, do its errand, leave a line.

The true Moon is visible within seconds of opening. Tonight's errand and tonight's line are one tap away. Everything else supports this, and a feature that does not is cut first.

**The loop: one lunar month is a chapter.**

1. You meet the Moon. Its mood carries over from your last visit.
2. You do tonight's errand under the real sky, for example finding it through the camera, where our Moon stands in place of the real one and gives you tonight's omen.
3. You leave one line.
4. At full moon the Moon reads your month back to you.
5. At the next new moon the month is printed as a page in your book.

## Idea: astronomy is body language

The Moon is a carved stone face that speaks gibberish with subtitles, and a creature you keep.

| Real sky | What the character does |
|---|---|
| Sun angle | Lights the true part of the face; near new moon mostly eyes and earthshine |
| Libration | Slow turn of the head |
| Phase | Temper: new = secretive, waxing = curious, full = grand, waning = nostalgic. Also what it asks you to write. |
| Distance | Nearer = larger and louder |
| Above or below your horizon | Awake and lively, or dozing ("from under the world"); rubbing wakes it, grumpily |
| Rare nights | Perigee full moon, eclipse, blue moon, a planet beside it, solstice and equinox: its own greeting and its own stamp border |

**Your rhythm is body language too.** Nights missed make it sulky for a tap or two. A run of nights makes it warm, and it gives you a nickname. Your birthday and the anniversary of your first visit are rare nights as well.

## API

**CycleCalcs v2**: https, free, no key, 300 requests a minute and 5,000 a day per IP; results may be used freely. Docs: https://www.cyclecalcs.com/api.html. All endpoints below answered 200 on 23 November 2026.

Endpoint to present: `GET https://www.cyclecalcs.com/v2/moon?lat=51.22&lon=4.40`

| Field in `data` | Use | Screen |
|---|---|---|
| `phase.name`, `phase.illumination_percent`, `phase.age_days` | Status line, tonight's writing prompt | Moon |
| `phase.waxing`, `phase.code` | Temper | Moon |
| `phase.illumination_phase_angle_deg` + `bright_limb.orientation_angle_deg` | Direction of sunlight | Moon |
| `bright_limb.parallactic_angle_deg` | Tilt as seen from here | Moon |
| `position_geocentric.distance_km` | Size and voice | Moon |
| `position_topocentric.horizontal.altitude_refracted_deg`, `.compass`, `.azimuth_deg` | Awake or dozing, where to look, the Catch screen's aim | Moon, Catch |
| `tropical_sign.name` | Symbolic line | Moon |
| `rise_set.rise`, `rise_set.set` | Tonight's times; the "Watch me rise" errand (either can be absent on a given day) | Month, Moon |
| `next_phases[]`: `name`, `instant` | Coming phases; marks on the month ring | Month |

Second endpoint: `/v2/libration?lat=..&lon=..`: `libration_topocentric.longitude_deg` and `.latitude_deg` (head turn), `topocentric.axis_position_angle_deg` (minus the parallactic angle: how far the face leans).

Third endpoint: `/v2/eclipses` → `eclipses[]`: `label`, `peak`. These are global: an eclipse is not necessarily visible from the user's place, and the app says so.

Other services:
- **Open-Meteo geocoding:** city search, no key.
- **Groq:** conversation and the full-moon read-back, only through a Supabase Edge Function.
- **astronomy-engine:** on the phone. It is the offline fallback and draws the birth chart, the month boundaries, the Sun's height, planet distances for errands, and the rare nights.

NASA Dial-A-Moon is used by us to check the rendering, not by the app.

## Screens and flow

```
Gate -> first visit: ritual -> Moon <-> Month <-> You
        returning:            Moon (tabs)      -> sign out
Moon -> Catch (camera)    Moon -> Ask (chat sheet)    Moon -> Tonight's line (sheet)
```

1. **Gate.** Moon in the dark behind two choices: email or Google. Wrong password gives a clear message. The session survives a restart.
2. **Moon** (home, first tab). The Moon fills the upper screen, with one status line below it and the night dial. Below that is the **Tonight** band: tonight's errand in one line with its action, and "Write tonight's line". Each gets a tick when done. "Ask the Moon" stays in thumb reach and opens the chat sheet.
   - **The Moon speaks first** (scripted, no AI quota):
     - a greeting that depends on how you have kept it;
     - a remark per tap, from rotating pools per temper;
     - tonight's omen: one per person per night, an image to think about, never a prediction. It is the reward of the Catch. On a night without a Catch errand, holding the Moon for 1.6 s still draws it;
     - a dizzy line when you shake the phone;
     - rubbing wakes it when it is below the horizon.
   - **Night dial:** as now. Dragging shows that night's real Moon, and when the dial stops the Moon tells of that night.
   - *Data: `/v2/moon`, nights, messages.*
3. **Catch: "find him"** (from the errand; augmented reality, storyboard in `moodboard/ar/`).
   - **Find:** the camera fills the screen. Our printed Moon stands in the sky where the real Moon is, covering it. He is placed by the compass heading and the phone's tilt. When he is off screen, an arrow at the edge and a line on the sheet ("Higher, and to the left") show the way.
   - **Hold:** once he sits in the ring, his eyes open wide. Holding still for about a second prints the ring around him, with haptic ticks.
   - **Pulled in:** the camera picture rushes towards him (scale and printed streaks closing in as paper, under a second, heavy haptic). It is our own animation, not the camera zoom.
   - **Omen:** big in the sky, he speaks tonight's omen with voice, mouth and subtitles. A slip then shows "Caught", and the stamp is printed into the month.
   - **No photo is kept.** Without camera permission the same search works over a printed sky. Without a compass he waits in the middle, and "I see it with my own eyes" counts on trust.
4. **Month** (tab, replaces Almanac).
   - **Ring:** the nights of this lunar month around the Moon. Past nights you visited are small prints, marked when caught or written. Coming nights show phase glyphs and rare nights.
   - **Tap a night:** a past night shows its line and the Moon's first words; a coming night turns the Moon page's dial to it.
   - **Below the ring:**
     - the month's intention;
     - tonight's rise and set, coming phases, eclipses and folklore;
     - the **book of months** (earlier printed pages, shareable as an image).
   - *Data: `/v2/moon`, `/v2/eclipses`, nights, months, messages.*
5. **You** (tab, replaces Chart and Memory). Birth-chart wheel around the Moon and one symbolic reading; what the Moon remembers (forget one or all); where you look from; sound; "Call me when the Moon rises" (notifications); delete all talks; sign out. *Data: profile, readings, memories.*

**The first-visit ritual** is scripted, not AI. The Moon asks name, birth date, birth time ("I do not know" is allowed) and birthplace, one at a time, with native pickers. Every step can be skipped.

Location permission is asked only when needed; picking a city is the alternative. Camera and motion permissions are asked on the first Catch, and notifications after the first catch.

### Errands

One a night, chosen from what is really possible tonight. "Not tonight" sets it aside without punishment, and the line still counts.

| Errand | When | Done by |
|---|---|---|
| Find me | the Moon is up | Catch |
| Watch me rise | moonrise after dusk, within 3 hours | Catch within 30 minutes of the rise |
| Find my companion | a planet within 5° | Catch; the reticle also marks the planet |
| See the ghost | crescent under 15 % lit, after dusk | Catch, then "did the dark part glow?" (earthshine) |
| Find me by day | up while the Sun is up | Catch |
| Find me under the world | the Moon is below your horizon | Catch, pointing the phone down: he peeks up through the ground |
| The dark task | new moon (within a day): he is lost in the Sun's glare | write the intention |

### Journal

- **Tonight's line:** one line a night, up to 200 characters. What the Moon asks depends on the quarter:
  - new: *what do you plant?* (this becomes the month's intention);
  - waxing: *one step taken*;
  - full: *what came to light?*;
  - waning: *what can go?*
- **The Moon's answer** is a short scripted reply that echoes your words and never adds to them.
- **At full moon** the Moon offers to read the month back. This is one AI call: your intention and lines go to `speak`. It costs one question, and the answer is kept with the month.
- **At the next new moon** the month is printed: ring of stamps, intention, lines, caught marks.

## States

| | Loading | Empty | Error or offline |
|---|---|---|---|
| **Gate** | Button shows progress | n/a | Clear message; input kept |
| **Moon** | Moon calculated on the phone, "the instrument is being aligned"; the print comes off the press | Chat: three suggested questions. First night: the errand is "Catch me" or the dark task, and the line prompt is explained | Saved data under three hours old, with its time; otherwise the calculated Moon, labelled; Retry. Errand and prompt still come from the phone's own calculation |
| **Catch** | "Waking the compass…"; he fades in when the heading is steady | n/a | No camera permission: printed sky. No compass or no motion: he waits in the middle, the direction in words, and "I see it". Low compass accuracy: "Wave the phone in a figure eight" |
| **Tonight's line** | "Saving…" on the button | The prompt for the quarter | Line kept in the field; "Try again" |
| **Month** | Ring outline with phase glyphs (calculated) | First month: one stamp for tonight and "the month fills as you visit"; no intention: the new-moon prompt | Calculated ring and last saved nights; Retry |
| **Read-back** | The Moon "turns the pages" | No lines this month: the Moon says so kindly, and nothing is sent | Scripted read-back quoting your intention and the count of nights |
| **You** | Wheel outline, placeholder lines | Birth details missing: start the ritual. Time unknown: no ascendant or houses. "The Moon knows nothing of you yet" | Wheel still shows; Retry; nothing looks deleted until it is |

**First open:** Gate → ritual → Moon, opening its eyes. **Location refused:** city search. **AI limit or error:** the Moon is "tired", says when to return, and offers a bundled phrase.

## Look

Chosen by the user on 24 November 2026 from mock-ups (A2). Reference `videoframe_22774.png`, as style only. A printed almanac, not a purple astrology app.

- **Page:** every screen is a sheet of parchment filling the whole screen, laid out on an 8-point grid with 20 px margins. Content sits on slips of paper (rounded cards with a hairline). Captions are small uppercase lines in dim ink.
- **Actions** (modern look, approved 5 December 2026, `moodboard/v2/`):
  - One main action per screen is an ink-filled button (56 pt, rounded).
  - Second actions are outlined; small ones stay underlined words.
  - Tonight's tasks are a checklist with round ticks.
  - Numbers are short pills.
  - Settings are a grouped list with printed icons and printed switches.
  - Every target is at least 44 pt.
- **Moon:** our own carved Moon printed on the paper in two inks with ordered dither, ink contours and a darker rim. Small pictures (stamps on the month ring) are cut from the same Moon. One live Moon floats above all tabs and glides to its place on each: large on the Moon page, the centre of the month ring, the heart of the birth chart. It never reloads.
- **Catch:** the camera fills the screen. The printed ring and the controls are drawn in paper colour over it, and a paper sheet holds the guidance. Our printed Moon stands in the sky with a soft paper glow.
- **Colour:** moss `#3C4A2A`, parchment `#ECE4CE`, band `#D5CCB2`, hairline `#BDB397`, ink `#26241E`, dim ink `#5C5543`, alarm `#8A2F1C`.
- **Type:** Jersey 15 (text and the Moon's words), Jacquard 24 (one- or two-word headings); both OFL.
- **Tabs:** a floating tab bar (band colour, rounded) with printed icons and labels: Moon, Month, You. The open tab is a paper pill.
- **Sheets:** writing tonight's line, asking the Moon and the Catch guidance are native sheets with a grabber, which stop at set heights.
- **Feel:** slow, quiet motion with springs; light haptic ticks, a heavy one when he pulls you in; Reduce Motion respected (no pull-in rush, a fade instead). Strong contrast, text 16px or larger. The Moon comes off the press line by line when the app opens, and so does each new stamp. Pages cross-fade; panels fade in.
- **Moodboard:** `moodboard/` beside this file. It holds the app screens of this direction (Moon with tonight's errand, Catch, Month, You); photos and references are to be added.

## Technology

- Expo SDK 58 in Expo Go, Expo Router, TypeScript, function components, `StyleSheet`.
- Moon: `@shopify/react-native-skia` fragment shader with Reanimated (built in `moon-asset/`).
- Supabase: login (email and Google), tables, Edge Function. Audio: `expo-audio`.
- New packages, all included in Expo Go (checked before installing):
  - `expo-camera`: Catch;
  - `expo-sensors`: tilt and shake (DeviceMotion);
  - `expo-notifications`: local only;
  - `expo-sharing`: month page image.
- `.env.local` holds only the Supabase URL and publishable key. The Groq key is a Supabase secret; the Google client secret stays in Supabase.

**AR without a frame processor:** Expo Go cannot analyse camera frames, so the Moon is placed by sensors, not by recognising the real Moon.
- **Direction:** `expo-location` true heading.
- **Height and roll:** gravity from DeviceMotion.
- **Projection:** the difference with the Moon's azimuth and altitude goes to screen pixels through a measured field of view per phone, smoothed against jitter.
- **Covering the real Moon:** our Moon is drawn far larger than the real one (about 8° across against half a degree), so compass error of a few degrees still covers it.
- **Performance:** while the camera is open, the Moon renders in low quality.

**Tables**, all with RLS and `user_id = auth.uid()`. SQL lives in `supabase/schema.sql`; changes are additive.
- `profiles`, `messages`, `memories`, `readings`: as before.
- `nights`: one row per night you visit, saved automatically. Columns: `line`, `caught_at`, `errand`, `month_start`.
- `months` (new): intention, read-back and when the page was printed, one per lunar month.
- `usage` (daily limit) is closed to the app.

**Conversation:**
- **What `speak` does:**
  - checks the login and the limit (20 questions per user per day);
  - adds sky facts and at most 8 memories;
  - returns speech, a mood (calm, joy, sorrow, stern, wonder) and things to remember.
- **The `readback` mode** gets the month's intention and lines and returns a short read-back in character.
- **Rules for the Moon:**
  - It never calculates numbers itself.
  - It never leaves its role; the consent screen says that an AI makes the answers and that journal lines are sent only when you ask for the read-back.
  - Medical, legal and money questions and predictions are turned away in character.
  - A crisis gets real help with phone numbers.
- **What is never sent:** birth date and place; only derived signs. How many nights you have met is shared with `speak`, so both sides agree on how well the Moon knows you.

**Notifications** are opt-in and local:
- at most one a night;
- only after dusk;
- for moonrise, a possible errand, or "the Moon wants to read your month" at full moon;
- turned off on the You page.

**Voice:** syllables recorded by the maker; the same schedule drives audio, jaw and subtitles. Subtitles always show; sound can be muted.

## Build order

**Done:** steps 1 to 13 of the first plan (tag `design-review-1` on `main`) and the living almanac (branch `living-almanac`: dial, compass, scripted lines, book of nights, one shared Moon).

**The month** (branch `lunar-month`, from `living-almanac`). Each step is committed on its own and tried on the phone before the next.

0. This plan and the moodboard screens. *Done when:* the user approves the pictures.
1. **Data:**
   - SQL for `nights` and `months`;
   - nights saved automatically;
   - month boundaries on the phone.

   *Done when:* account B cannot read or change account A's lines or months.
2. **Creature:**
   - awake or dozing, rubbing;
   - lasting mood, nickname;
   - shake;
   - rare nights;
   - larger remark pools.

   *Done when:* every new line uses only real numbers, tested.
3. **Errands:** chosen from the real sky; the Tonight band. *Done when:* tests show the right errand for known nights and places.
4. **Catch, "find him":**
   - camera with our Moon placed in the sky;
   - hold ring, pull-in, the omen;
   - printed stamp;
   - fallbacks.

   *Done when:* outdoors on the phone, he covers the real Moon and the omen plays.
5. **Journal:** tonight's line, intention, scripted replies.
6. **Month page:** ring, book of months, almanac content moved, the Moon in the ring.
7. **You page:** chart and memory together; tabs renamed.
8. **Read-back:**
   - full-moon read-back (`speak` version 10);
   - month page printed at new moon;
   - sharing.
9. **Notifications.**
10. **Polish:**
    - every state;
    - Reduce Motion, accessibility labels;
    - riddles at the quarters;
    - presentation rehearsal.

**Cut order if late:** sharing the month image → riddles → shake → notifications → familiarity nickname → voice (subtitles stay).
**Never cut:** live data, login, RLS, every state, the lit Moon, tonight's errand and line.
**Not in this version:** full star sky, push notifications from a server, streaming replies, stored photos.

## Risks

| Risk | Response |
|---|---|
| Moon too slow on a phone, worse with the camera open | Low quality (no cast shadows) and a smaller render while the camera is open |
| Compass and tilt are inaccurate near metal or indoors, so our Moon drifts beside the real one | He is drawn large with a glow; heading smoothed; accuracy shown with the figure-eight hint; "I see it" on trust |
| Clouds for days, nothing to catch | "Not tonight" is free; the line and the dark task still count |
| AI limit reached during presentation | Keep quota free that day; bundled phrases; scripted read-back |
| Supabase paused after a week idle | Open it weekly and the day before |
| Google login breaks when the IP changes | Update Site URL; email login as the demo route |

## Open decisions

1. Final name: Noctuary?
2. Riddles: a typed answer or three printed choices? To be tried at step 10.

## Next step

1. Run `supabase/lunar-month.sql` in the SQL Editor; deploy `speak` version 10 (both files in `supabase/functions/speak/`).
2. Try on the phone: the Catch outdoors with the real Moon (does he cover it?), rubbing and shaking, a notification at moonrise, sharing a month page.
3. Merge `lunar-month` into `main` after that.
