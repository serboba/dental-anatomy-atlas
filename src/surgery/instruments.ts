// The instruments of the procedures: which picture shows an instrument named in a step (public/shots/instruments/,
// taken by pipeline/instrument_shots.mjs from our own 3D models) and one line on what it is for (docs/CONTENT.md).
export interface InstrumentInfo {
  picture: string;
  use: string;
}
const CATALOGUE: [RegExp, InstrumentInfo][] = [
  [/syringe with side-vented|saline syringe|air syringe/i, { picture: '', use: '' }],
  [/aspirating syringe/i, { picture: 'syringe', use: 'Holds the cartridge. Pulling the ring back (aspirating) shows whether the needle lies in a vessel before anything is injected.' }],
  [/implant drills/i, { picture: 'drills', use: 'Each one a little wider than the last. The dark rings mark 8, 10 and 12 mm of depth.' }],
  [/implant driver/i, { picture: 'implantdriver', use: 'Its six-sided tip fits into the implant, the cap or the screw and turns it.' }],
  [/^implant$/i, { picture: 'implant', use: 'A titanium screw that replaces the root. Its rough surface is what bone grows onto.' }],
  [/healing cap/i, { picture: 'healingcap', use: 'Closes the implant and shapes the gum around it until the crown is made.' }],
  [/ultrasonic root-end/i, { picture: 'ultrasonic', use: 'A bent tip, 3 mm long, that vibrates very fast. It reaches the canal from the cut end of the root.' }],
  [/micro-plugger/i, { picture: 'microplugger', use: 'A tiny blunt end, bent like the ultrasonic tip, that presses the cement into the root-end cavity.' }],
  [/^sinus elevator/i, { picture: 'microplugger', use: 'Blunt and bent. It slides along the bone under the lining and lifts it without cutting. (Drawn with the shape of a plugger.)' }],
  [/small plugger/i, { picture: 'microplugger', use: 'A blunt end that brings the grains into place and settles them lightly.' }],
  [/contra-angle handpiece/i, { picture: 'highspeed', use: 'Its head is set at an angle to reach back teeth. For implants it turns slowly and with force, flushed with sterile saline.' }],
  [/scalpel/i, { picture: 'scalpel', use: 'The small curved No. 15 blade cuts mucosa and periosteum down to the bone in one stroke.' }],
  [/periosteal elevator/i, { picture: 'molt', use: 'Its flat blade slides on the bone and lifts gum and periosteum together, in one layer.' }],
  [/retractor/i, { picture: 'retractor', use: 'Rests on bone and holds the flap, cheek or lip away, so that they are protected and you can see.' }],
  [/forceps clamp|clamp forceps|mosquito|tissue forceps/i, { picture: '', use: '' }],
  [/forceps/i, { picture: 'forceps', use: 'The beaks grip the root just below the crown; the tooth is moved with them, not pulled.' }],
  [/straight elevator|^elevator/i, { picture: 'elevator', use: 'Works between tooth and bone and widens the socket. It never leans on the neighbouring tooth.' }],
  [/high-speed/i, { picture: 'highspeed', use: 'Cuts enamel and dentin quickly under a water spray, which keeps the pulp cool.' }],
  [/straight surgical handpiece/i, { picture: 'straight', use: 'Drives long surgical burs with sterile saline cooling; it blows no air into the wound.' }],
  [/round bur with saline/i, { picture: 'straight', use: 'A round bur in the straight surgical handpiece, cooled with sterile saline: it wears the bone away in small strokes.' }],
  [/fissure bur/i, { picture: 'fissurebur', use: 'Cuts along its side: for straight cuts through bone or tooth.' }],
  [/round bur|round or pear|round and fissure/i, { picture: 'roundbur', use: 'Cuts with its ball-shaped head: for opening a hole and for taking out soft decay.' }],
  [/curette/i, { picture: 'curette', use: 'A small spoon that scoops soft tissue and loose pieces out of a hole in the bone.' }],
  [/suction|saliva ejector/i, { picture: 'suction', use: 'Keeps blood and saline out of the way, so that the field stays visible.' }],
  [/haemostat/i, { picture: 'hemostat', use: 'A curved clamp. Here it does not grip: it is pushed in closed, opened in the depth and drawn out open, so that tissue is parted, not cut.' }],
  [/needle holder/i, { picture: 'needleholder', use: 'Grips the curved needle; a turn of the wrist carries it through the tissue.' }],
  [/curing light/i, { picture: 'curelight', use: 'Blue light that hardens bond and composite. Hold it close and still, and do not look into it.' }],
  [/k-files|nickel-titanium/i, { picture: 'kfile', use: 'Thin files that scrape the canal walls. The rubber stop marks the measured length.' }],
];
/** Picture and purpose of an instrument named in a step, if we have a model of it. */
export function instrumentPicture(name: string): InstrumentInfo | null {
  const hit = CATALOGUE.find(([re]) => re.test(name))?.[1];
  return hit?.picture ? hit : null;
}
