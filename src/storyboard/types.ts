// The storyboard of a Divan Reel (storyboard-fa.md §2), and the content it is made from. Pure types: the site's
// writer (lib/agents) and the renderer share them. One style for every template: the navy room of «تصمیم امروز».
import type { Look } from "../map-engine/camera";
import type { MapObjectId, ObjectMove } from "../map-engine/object-ids";

export type TemplateId =
  | "today"
  | "advisor"
  | "scenarios"
  | "number"
  | "council"
  | "week"
  | "dilemma"
  | "table3"
  | "redline"
  | "strait"
  | "fronts"
  | "bases";

export type HookType = "question" | "odd-number" | "wrong-belief" | "object-close-up" | "before-after" | "countdown";
export type EndingType = "loop-to-hook" | "one-word-question" | "callback";

/** One of the three ideas the concept writer offers for a video (storyboard-fa.md §3). */
export type Concept = {
  one_line: string;
  idea_family: string;
  hook: { type: HookType; text: string };
  anchor: { asset: string; regions: string[] };
  beats: string[];
  twist_at_beat: number;
  ending: { type: EndingType; line: string };
  new_because: string[];
  /** the objects the roads or beats show (for the novelty rules) */
  objects?: string[];
};

/** What a published video leaves behind, for the novelty rules (storyboard-fa.md §4). */
export type Fingerprint = {
  id: string;
  day: string;
  template: TemplateId;
  idea_family: string;
  hook_type: HookType;
  ending_type: EndingType;
  anchor_asset: string;
  /** the map region of the hook (Divan: not again within 5 days) */
  hook_region?: string;
  objects: string[];
  opening_shot: { layer: string; camera: string };
  words?: string[];
};

export type ObjectId = "barrel" | "tanker" | "banknote" | "treaty" | "table" | "shield" | "mine" | "pipeline" | "container" | "megaphone" | "scale" | "factory";

/** `place` (a PLACES_FA id): the figure stands on the map there (Hormuz for oil), the camera on it; none: a panel */
export type ChartSpec = { title: string; unit: string; points: number[]; first: string; last: string; source: string; digits?: number; place?: string };

/** A mark on the map: what appears, where, in whose colour. Coordinates are [lon, lat]. */
export type Mark =
  | { kind: "fill"; a3: string; color: string; /** breathes while it is the beat's subject (the renderer sets it) */ pulse?: boolean }
  /** a polygon is drawn only with its source: an official advisory area (UKMTO, JMIC) or an incident's exact area (round 7); it is clipped to the water */
  | { kind: "hatch"; a3?: string; polygon?: [number, number][]; color: string; source?: { kind: "advisory" | "incident"; ref: string } }
  | { kind: "claim"; coords: [number, number][]; color: string }
  | { kind: "dashed"; coords: [number, number][]; color: string }
  | { kind: "comet"; coords: [number, number][]; color: string; loop?: boolean }
  | { kind: "pins"; points: { lon: number; lat: number }[]; color: string; counter?: string; /** the source gives the place only roughly: drawn as an area, not a precise pin */ area?: boolean }
  | { kind: "callout"; lon: number; lat: number; bold: string; sub?: string; color?: string; /** whose claim: its flag beside the words */ a3?: string }
  | { kind: "measure"; a: [number, number]; b: [number, number] }
  | { kind: "label"; t: string; lon: number; lat: number }
  | { kind: "flag"; a3: string; lon: number; lat: number }
  /** a real thing of the story standing or moving on the map (topics.ts places it, map-engine/objects.tsx draws it) */
  | { kind: "object"; id: MapObjectId; lon: number; lat: number; move?: ObjectMove; path?: [number, number][]; color?: string; /** frames after it lands when it catches fire */ fire?: number | boolean; sign?: string; size?: number; /** a type of its kind (shahed, male, f35, su35, ballistic, cruise, majlis, capitol) */ variant?: string; /** an approaching ship: frames to its point (the renderer sets it from the incident) */ arrive?: number; wind?: [number, number]; /** the beat's main thing (the renderer sets it) */ main?: boolean; /** round 7: how many the line says («شش نفتکش»); one when absent */ count?: number; /** a ship's lane (its clock is the Reel's, ships.ts): the same lane, the same ship */ lane?: string; /** the renderer's: where along its way the ship is (km) at frame f0 */ s0?: number; f0?: number; /** pass 4, a pipeline: frames after it lands when its oil stops */ stop?: number; /** pass 5: a followed pipeline draws over this many frames */ draw?: number }
  /** round 8: a numbered disc (۱ ۲ ۳) exactly at an incident or place, on water for a sea event; its words are in the beat's legend */
  | { kind: "marker"; n: number; lon: number; lat: number; /** an event at sea: the disc stands on water, off the coast */ sea: boolean; /** a strike landed here: a burst under the disc */ hit?: boolean }
  /** round 8: a real sea lane (routes.json), drawn faint and only on the water */
  | { kind: "lane"; id: string; coords: [number, number][] }
  | { kind: "share"; lon: number; lat: number; /** 0…1, read from the line (نیمی, یک‌سوم, ۳۰ درصد) */ share: number; /** the line's own words for it */ label: string; color?: string };

export type Road = { key: string; color: string; title: string; cost: string; source: string; object: ObjectId; risk?: number | null };

/**
 * upgrade-1204 (Ali, 4 Dec 2026: «veo okye»): an AI plate under a beat. A Veo clip of the physical map-table objects
 * (ships, the strait, a mine, oil, money) fills the whole frame while the beat plays; the code keeps every word, number,
 * label and caption on top, and an AI chip is drawn on every frame the plate is seen (ahura-video-qc G9). The map
 * itself, routes, counts and places never come from a plate (ahura-ai-video-gen §10).
 */
export type Plate = {
  /** file in the bundle's public folder, e.g. "plates/v1.mp4" */
  src: string;
  /** seconds into the clip where the beat starts (its clean range); the hook's plate keeps LOOP frames before it for the loop tail */
  from?: number;
  /** px the picture is raised (negative) so its hero sits in the art zone, clear of the source line and captions */
  shift?: number;
  /** seconds of usable clip (Veo: 8); a run never reads past it */
  until?: number;
  /** playback rate (Veo's 24 fps clips are never slowed below 0.75) */
  rate?: number;
  /** what the plate shows (asset log, storyboard) */
  shows: string;
};

/** A beat: one narrator line and what shows it. The director cuts every beat into shots of 1 to 2 seconds. */
export type Beat = BeatBody & { plate?: Plate; /** narration-1211: the writer's own visual intents for words of the line (narration.ts) */ visuals?: import("./narration").Visual[] };
type BeatBody =
  | { kind: "hook"; cue: string; say?: string; look: Look; title: string; sub?: string; marks?: Mark[]; /** round 8: the words of the numbered places, in a fixed box (legend.ts) */ legend?: { n: number; text: string }[]; region?: string; /** where the first frame looks from: the globe (a dive), across (a pan) or very close; the concept sets it */ from?: Look; opening?: string }
  | { kind: "map"; cue: string; say?: string; look: Look; marks: Mark[]; caption?: string; source?: string; clear?: boolean; /** round 8: the words of the numbered places, in a fixed box (legend.ts) */ legend?: { n: number; text: string }[] }
  | { kind: "chart"; cue: string; say?: string; chart: ChartSpec }
  | { kind: "number"; cue: string; say?: string; big: string; unit: string; text: string; source: string }
  | { kind: "flags"; cue: string; say?: string; a3: string[]; title: string }
  | { kind: "demand"; cue: string; say?: string; a3: string; look: Look; wants: string; source: string; marks?: Mark[] }
  | { kind: "road"; cue: string; say?: string; road: Road; /** the road drawn on the live map in its own colour (analysis): where the camera looks, what it draws */ look?: Look; marks?: Mark[] }
  | { kind: "gauge"; cue: string; say?: string; label: string; ends: [string, string]; roads: Road[] }
  | { kind: "poll"; cue: string; say?: string; q: string; options: { key: string; color: string; title: string }[]; chip: string; site: string };

export type BeatKind = Beat["kind"];

/** Everything a Reel says and shows, as the writer hands it over (props of the composition «decision»). */
export type ReelContent = {
  format: "decision";
  /** the storyboard engine's content (the old «decision» props have none: they are converted, fromDecision.ts) */
  engine: "storyboard";
  template: TemplateId;
  video_id: string;
  kicker: string;
  date: string;
  concept: Concept;
  beats: Beat[];
  /** «roads» (today and its family: red, blue, green) or «actors» (the map templates): never both (map-engine-fa.md §5) */
  convention: "roads" | "actors";
  badge?: string;
  /** where it is posted: a Reel runs 15–90 s, a YouTube video longer (checks.ts LENGTH); the content sets the length */
  platform?: "reels" | "youtube";
  /** what the fact-check gate cut or rewrote before this was drawn (lib/agents/factcheck.ts), for the owner's desk */
  factcheck?: { beat: number; field: string; before: string; after: string; why: string }[];
  /** a label on the screen: this is Divan's analysis, made with AI */
  ai_label?: string;
  /** round 8: the map's callouts are numbered discs with a legend already (legend.ts): enrich() leaves the content as it is */
  legend?: boolean;
  /** owner, 3 Dec 2026: «map» when the topic is a place, «desk» when it is not (acts.ts isGeographic; enrich sets it) */
  room?: "map" | "desk";
};

export type Picture = { layer: "map" | "chart" | "number" | "flags" | "road" | "gauge" | "poll" | "title"; asset: string; beat: number; view?: string };
export type Motion = { camera: "dive" | "pan" | "push" | "push-close" | "hold-breathe" | "pull-out" | "pen" | "none"; look?: Look; /** pass 4: the numbered disc this shot turns to (its legend row lights) */ focus?: number; /** pass 5: a followed line: frames from this shot to its end shot (its line draws until then) */ follow?: number; /** the first shot only: where the camera starts (the concept's opening) */ from?: Look; object: { id: string; do: string; at_word?: string }[] };
export type ShotText = { header?: string; sub?: string; chips: string[]; source?: string; caption_keyword?: string };
export type Sound = { sfx?: "hit" | "whoosh" | "tick" | "pop" | "rise" | "swish" | "badge"; at_word?: string; music?: string };
export type Transition = "cut" | "push" | "slide" | "pop" | "dive" | "loop";

export type Shot = {
  n: number;
  /** seconds from the Reel's start */
  start: number;
  dur: number;
  beat: number;
  at_word: string | null;
  /** when that word is said, seconds from the Reel's start (null: no narrator on this shot) */
  word_at: number | null;
  picture: Picture;
  motion: Motion;
  text: ShotText;
  sound: Sound;
  transition_out: Transition;
  meaning: string;
  /** the marks this shot brings onto the map, by index into its beat's marks */
  marks: number[];
  /** constant-set-1212: seconds when each of `marks` lands inside the shot (director landsOf); absent = at the shot's start */
  lands?: number[];
  /** the view of a beat inside its picture: which of a road's three views, which share of a chart's pen */
  view: number;
  /** video-1222: seconds (from the Reel's start) when the beat's next view comes inside this shot without a cut: a 2.5 s
   *  shot can hold a road's cost or a figure's unit and source, which the 1-2 s engine gave shots of their own */
  viewAt?: number[];
};

export type Storyboard = {
  video_id: string;
  project: "divan";
  template: TemplateId;
  idea_family: string;
  concept: Concept;
  fps: number;
  total: number;
  voice: { file: string; from: number; frames: number; cue: string }[];
  words: { text: string; at: number; end: number; cue: string }[];
  shots: Shot[];
  checks: { max_static_s: number; max_words_on_screen: number; max_words_per_shot: number; sync_tolerance_s: number; end_after_last_word_s: number };
  /** narration-1211: every clause's visual beat on its word (narration.ts planIntents), set by Root before drawing */
  intents?: import("./narration").Intent[];
  /** narration-1211: the whole narration as phrase pages (narration.ts subtitlePages) */
  subs?: import("./narration").SubPage[];
};
