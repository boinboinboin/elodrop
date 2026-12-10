import {
  Composition,
  staticFile,
  type CalculateMetadataFunction,
} from "remotion";
import { LineRace } from "./LineRace";
import { Race, type RaceData, type RaceProps, RACES, timeline } from "./Race";

const FPS = 30;
const calculateMetadata: CalculateMetadataFunction<RaceProps> = async ({
  props,
}) => {
  const data: RaceData = await fetch(
    staticFile(`data/${props.list}.json`),
  ).then((r) => r.json());
  return {
    props: { ...props, data },
    durationInFrames: timeline(data, props, FPS).total,
  };
};

// The club races of one pool, v2: with the players counted in each club's strength, as a bar race
// (clubs-v2-bars-<pool>-portrait) and as a line race (clubs-v2-lines-<pool>-portrait), portrait only; and the combined
// club race as a line race, with each club's rank in the five pools (clubs-v2-lines-combined-portrait)
const V2_POOLS = ["men", "women", "mensDoubles", "womensDoubles", "mixedDoubles"];
// The U19 races as line races too
const U19_RACES = Object.keys(RACES).filter((list) => list.startsWith("u19-"));

// One composition per race and format: <race>-portrait (9:16, Reels/TikTok/Shorts) and <race>-landscape (16:9)
export function Root() {
  return (
    <>
      {V2_POOLS.flatMap((pool) =>
        (["bars", "lines"] as const).map((style) => (
          <Composition
            key={`clubs-v2-${style}-${pool}`}
            id={`clubs-v2-${style}-${pool}-portrait`}
            component={style === "bars" ? Race : LineRace}
            width={1080}
            height={1920}
            fps={FPS}
            durationInFrames={1}
            defaultProps={{ list: `clubs-${pool}`, from: "2009-09-01", framesPerWeek: 5, data: null, contributors: true } as RaceProps}
            calculateMetadata={calculateMetadata}
          />
        )),
      )}
      {/* The combined club race as a line race, with each club's rank in the five pools */}
      <Composition
        id="clubs-v2-lines-combined-portrait"
        component={LineRace}
        width={1080}
        height={1920}
        fps={FPS}
        durationInFrames={1}
        defaultProps={{ list: "clubs-combined", from: "2009-09-01", framesPerWeek: 5, data: null } as RaceProps}
        calculateMetadata={calculateMetadata}
      />
      {/* The U19 races as line races: u19-v2-lines-<list>-portrait */}
      {U19_RACES.map((race) => (
        <Composition
          key={race.replace("-", "-v2-lines-")}
          id={`${race.replace("-", "-v2-lines-")}-portrait`}
          component={LineRace}
          width={1080}
          height={1920}
          fps={FPS}
          durationInFrames={1}
          defaultProps={{ list: race, from: "2009-09-01", framesPerWeek: 5, data: null } as RaceProps}
          calculateMetadata={calculateMetadata}
        />
      ))}
      {Object.keys(RACES).map((list) =>
        (
          [
            ["portrait", 1080, 1920],
            ["landscape", 1920, 1080],
          ] as const
        ).map(([format, width, height]) => (
          <Composition
            key={`${list}-${format}`}
            id={`${list}-${format}`}
            component={Race}
            width={width}
            height={height}
            fps={FPS}
            durationInFrames={1}
            defaultProps={
              {
                list,
                from: "2009-09-01",
                framesPerWeek: 5,
                data: null,
              } as RaceProps
            }
            calculateMetadata={calculateMetadata}
          />
        )),
      )}
    </>
  );
}
