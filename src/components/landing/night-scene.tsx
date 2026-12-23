import { ScrollScene } from "./scroll-scene";

/** Roofs along the bottom of the picture. Windows are lit only on the right, away from the text. */
export function Street({ className = "" }: { className?: string }) {
  const houses = [[0, 210, 150], [190, 170, 210], [350, 250, 130], [590, 180, 190], [760, 230, 150], [980, 170, 230], [1140, 260, 140]];
  return (
    <svg className={`street ${className}`} viewBox="0 0 1400 320" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      {houses.map(([x, w, h], i) => (
        <g key={x}>
          <path d={`M${x - 14} ${320 - h}L${x + w / 2} ${320 - h - w * 0.36}L${x + w + 14} ${320 - h}V320H${x - 14}Z`} fill={i % 2 ? "#12171a" : "#171d21"} />
          {[0.2, 0.58].map((at, k) => <rect key={at} x={x + w * at} y={320 - h + 34} width={w * 0.2} height="44" fill={x > 700 && (i + k) % 2 ? "#e9eff3" : "#2a343b"} />)}
        </g>
      ))}
    </svg>
  );
}

/** One enquiry, from the form at night to a booked visit. The picture is for the eyes only: the steps beside it say the same in text. */
export function NightScene({ steps }: { steps: readonly (readonly [string, string, string])[] }) {
  return (
    <ScrollScene className="night">
      <div className="scene-stage on-dark" aria-hidden="true" inert>
        <div className="sky sky-early scrub" />
        <div className="sky sky-day scrub" />
        <div className="stars scrub" />
        <div className="moon scrub" />
        <div className="sun scrub" />
        <Street className="scrub" />
        <div className="scene-set">
          <div className="scene-actors">
            <div className="clock"><p className="scrub"><span>Tuesday, 8:40 PM</span><span>Wednesday, 8:00 AM</span><span>Wednesday, 9:15 AM</span></p></div>
            <div className="mini-rack">{["New", "Contacted", "Booked"].map((name) => <div key={name}><b>{name}</b></div>)}</div>
            <div className="mini-card scrub">
              <p className="mini-top"><b>Marguerite Dell</b></p>
              <div className="mini-body">
                <p><b>Storm damage repair</b></p>
                <p className="mini-next"><span className="mini-call scrub">Call back, today</span><span className="mini-visit scrub">Visit, Thursday 8:00 AM</span></p>
              </div>
            </div>
            <div className="mini-form scrub">
              <p className="mini-label">Your website form</p>
              <p><b>Marguerite Dell</b></p>
              <p className="mini-typed scrub">The wind took some shingles off. Can someone come and look?</p>
              <p className="mini-send scrub">Send</p>
            </div>
            <div className="mini-phone scrub">
              <p className="mini-label">Harrow &amp; Pike Roofing</p>
              <p className="mini-bubble mini-bubble-1 scrub">Hi Marguerite, this is Harrow &amp; Pike Roofing. We have your enquiry about storm damage repair. <u>open booking page</u></p>
              <p className="mini-bubble mini-bubble-2 scrub">Hi Marguerite, it’s Harrow &amp; Pike Roofing again. Would you like us to come and look? <u>open booking page</u></p>
              <div className="mini-booking scrub"><p>Thursday</p><p className="mini-time scrub">8:00 AM</p><p className="mini-booked scrub">Your visit is booked</p></div>
            </div>
            {["Thursday, 8:00 AM", "Saturday, 9:00 AM"].map((when, i) => (
              <p key={when} className={`mini-later mini-later-${i} scrub`}><span>Next message</span><b>{when}</b><span className="mini-strike scrub" /></p>
            ))}
          </div>
        </div>
      </div>
      <ol className="scene-beats">
        {steps.map(([when, step, detail]) => (
          <li key={step}>
            <div>
              <p className="text-lg font-semibold text-steel sm:text-xl">{when}</p>
              <h3 className="mt-2 text-3xl leading-[1.05] font-extrabold sm:text-6xl">{step}</h3>
              <p className="mt-4 max-w-[32ch] text-lg sm:text-xl">{detail}</p>
            </div>
          </li>
        ))}
      </ol>
    </ScrollScene>
  );
}
