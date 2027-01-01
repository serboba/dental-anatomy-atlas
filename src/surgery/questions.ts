// Questions of the "Test yourself" mode, asked in the step they belong to. Every answer stands in the text of that step
// (or the one before it): nothing new is claimed here. On the review list in docs/CONTENT.md.
export interface Question {
  /** asked while this step (from 1) is on screen */
  step: number;
  ask: string;
  right: string;
  wrong: string[];
  why: string;
}

const BLOCK: Question[] = [
  {
    step: 2,
    ask: 'The needle has gone in 25 mm and you feel no bone. What now?',
    right: 'Do not inject: draw back and aim again',
    wrong: ['Go deeper until you feel bone', 'Inject slowly where you are'],
    why: 'Without bone contact the tip is probably too far back, near the parotid gland and the facial nerve. An injection there can paralyse one side of the face for some hours.',
  },
];

export const QUESTIONS: Record<string, Question[]> = {
  'simple-extraction': [
    { step: 1, ask: 'Which finding is a reason to plan a surgical extraction instead?', right: 'Curved or bulbous roots', wrong: ['One straight, conical root', 'A strong crown'], why: 'Curved or thickened roots, a weak crown or dense bone make a simple extraction fail.' },
    ...BLOCK,
    { step: 4, ask: 'What may the elevator rest on?', right: 'Only on bone', wrong: ['On the neighbouring tooth', 'On the crown of the opposite tooth'], why: 'Levering against a neighbour can loosen it.' },
    { step: 5, ask: 'Where do the beaks of the forceps grip?', right: 'On the root, below the gum line', wrong: ['On the biting edge', 'On the middle of the crown'], why: 'Gripped on the crown, the tooth can break. Push the beaks down along the root first.' },
    { step: 6, ask: 'The root tip ends in a flat, sharp edge. What does it mean?', right: 'A piece is still in the socket', wrong: ['The tooth is complete', 'The socket wall has broken'], why: 'A complete root tip is smooth and rounded.' },
    { step: 8, ask: 'Why should the patient not rinse on the first day?', right: 'Rinsing can wash out the clot', wrong: ['Rinsing makes the numbness last longer', 'Water softens the bone'], why: 'Without its clot the socket can become a dry socket.' },
  ],
  filling: [
    { step: 1, ask: 'A fissure looks soft and stained. Should you probe it firmly?', right: 'No: look, do not dig', wrong: ['Yes, until the probe sticks', 'Yes, but only with water spray'], why: 'A sharp probe can break the enamel and spread bacteria.' },
    ...BLOCK,
    { step: 3, ask: 'Why must the tooth stay dry?', right: 'Saliva on the etched surface ruins the bond', wrong: ['Water makes composite swell at once', 'Saliva stains the enamel'], why: 'Composite bonded to a contaminated surface leaks and fails early.' },
    { step: 4, ask: 'What decides the shape of the cavity for composite?', right: 'How far the caries goes', wrong: ['A fixed outline over all fissures', 'The width of the bur'], why: 'The cavity follows the caries. Healthy tooth is not cut away to prevent caries.' },
    { step: 5, ask: 'How does well-etched, dried enamel look?', right: 'Frosty white', wrong: ['Shiny', 'Brown'], why: 'The acid roughens the surface, so that it scatters the light.' },
    { step: 6, ask: 'Why is conventional composite put in layers of about 2 mm?', right: 'Thicker layers cure poorly and pull away from the walls', wrong: ['It saves material', 'It makes the filling softer'], why: 'The light does not reach deep enough, and composite shrinks as it hardens. Bulk-fill composites are made for thicker layers.' },
  ],
  'root-canal': [
    { step: 1, ask: 'How many canals do most lower first molars have?', right: 'Three: two mesial, one distal', wrong: ['Two: one in each root', 'Four: two at the front, two at the back, always'], why: 'The mesial root usually holds two canals. (The model shows one canal per root.)' },
    { step: 3, ask: 'What does the rubber dam protect the patient from?', right: 'Swallowing or inhaling files and irrigant', wrong: ['Pain from the injection', 'Cracks in the root'], why: 'It also keeps saliva, and its bacteria, out of the canals.' },
    { step: 4, ask: 'A piece of the chamber roof is left in place. What is the danger?', right: 'It hides the opening of a canal', wrong: ['It makes the tooth too strong', 'It warms up during curing'], why: 'Only without its roof can every canal be found and entered in a straight line.' },
    { step: 5, ask: 'How far do the files go?', right: 'To 0.5–1 mm short of the tip seen on the X-ray', wrong: ['1 mm beyond the tip', 'Half way down the root'], why: 'Beyond the tip, debris and irrigant are pushed into the tissue; too short, infected tissue stays behind.' },
    { step: 6, ask: 'What does most of the cleaning where the files do not reach?', right: 'The irrigant', wrong: ['The file', 'The paper point'], why: 'Files shape the canal; hypochlorite dissolves tissue and kills bacteria where files do not reach.' },
    { step: 8, ask: 'Why is a crown or onlay usually advised later?', right: 'A root-filled molar without cusp cover can split', wrong: ['The gutta-percha would melt', 'The canals would open again'], why: 'The biting force drives the weakened cusps apart.' },
  ],
  'caldwell-luc': [
    { step: 1, ask: 'Why not look for this root tip through the socket?', right: 'It has moved forward: searching blindly can push it further in', wrong: ['The socket has already healed', 'The socket is numb'], why: 'Here the tip lies about 1 cm in front of the socket. Blind probing also widens the opening into the sinus.' },
    { step: 3, ask: 'Where must the suture line lie in the end?', right: 'On sound bone, away from the window', wrong: ['Right over the window', 'In the loose cheek, with no bone under it'], why: 'Over a hole in the bone a wound heals poorly and can leave an opening into the sinus.' },
    { step: 4, ask: 'Which nerve is found and protected while the flap is raised?', right: 'The infra-orbital nerve', wrong: ['The lingual nerve', 'The inferior alveolar nerve'], why: 'It leaves its foramen below the eye and runs into the flap. Crushed, it leaves cheek, nose and upper lip numb.' },
    { step: 5, ask: 'Between which two limits lies the window?', right: 'Above the root tips, below the infra-orbital foramen', wrong: ['Between the roots, as low as possible', 'Above the infra-orbital foramen'], why: 'Cutting into the roots kills their pulp; the nerve lies above.' },
    { step: 7, ask: 'What is the patient told for about the next two weeks?', right: 'Do not blow your nose. If you have to sneeze, open your mouth', wrong: ['Blow the nose often to clear the blood', 'Drink only through a straw'], why: 'Pressure in the sinus, or suction in the mouth, can open the wound.' },
  ],
  implant: [
    { step: 1, ask: 'How much bone should be left above the canal of the nerve?', right: 'At least 2 mm', wrong: ['None, touching is enough', 'At least 10 mm'], why: 'And the drill tip cuts 0.4 to 1.5 mm deeper than its mark: that comes on top.' },
    { step: 2, ask: 'Does pain warn you when the drill comes close to the nerve?', right: 'Not reliably: only measuring protects the nerve', wrong: ['Yes, always', 'Yes, if only the gum was numbed'], why: 'In a trial with infiltration only, drilling closer to the nerve did not hurt more. Sudden sharp pain is still a reason to stop and check.' },
    { step: 3, ask: 'Why is there no releasing cut on the tongue side?', right: 'The lingual nerve runs there', wrong: ['The gum is too thick there', 'The implant would show through'], why: 'The flap is opened towards the cheek instead, with the front release kept clear of the mental nerve.' },
    { step: 5, ask: 'The drill breaks through the tongue-side bone. Why can that become an emergency?', right: 'Bleeding in the floor of the mouth can block the airway', wrong: ['The implant would be too long', 'The tongue goes numb at once'], why: 'The swelling pushes the tongue up and back.' },
    { step: 7, ask: 'The implant reaches its full turning force before it is all the way in. What do you do?', right: 'Back it out and widen the bed', wrong: ['Turn harder', 'Leave it standing out'], why: 'Forcing it over-compresses the bone.' },
    { step: 9, ask: 'The lip is still numb when the anaesthetic should have worn off. What now?', right: 'Treat it as an emergency: scan at once', wrong: ['Wait six weeks', 'Repeat the anaesthetic'], why: 'If the implant touches the canal it comes out, best within 36 hours.' },
  ],
  apicoectomy: [
    { step: 1, ask: 'What usually comes before root-end surgery?', right: 'Repeating the root canal treatment from above', wrong: ['Taking out the neighbouring tooth', 'A bone graft'], why: 'Surgery is the choice when treatment from above is not possible or has not helped.' },
    { step: 2, ask: 'Why wait about 15 minutes after the injection?', right: 'So that the small vessels close: bleeding would hide the root tip', wrong: ['So that the lip can move again', 'So that the needle mark can close'], why: 'The vasoconstrictor needs time. The gum turns pale when it works.' },
    { step: 5, ask: 'How do you tell root from bone?', right: 'The root is yellower, harder, smooth and does not bleed', wrong: ['The root is softer and bleeds more', 'You cannot tell them apart'], why: 'A dye also marks the ligament as a fine line round the root.' },
    { step: 7, ask: 'Why are 3 mm cut off?', right: 'Most side branches of the canal lie there', wrong: ['The bur is 3 mm wide', 'To make the root lighter'], why: 'Files and rinsing do not reach them.' },
    { step: 7, ask: 'How is the cut through the root made?', right: 'Straight across, at a right angle to the root', wrong: ['At 45 degrees', 'Along the root'], why: 'A slanted cut opens more dentin tubules and easily leaves the far side uncut.' },
    { step: 9, ask: 'What fills the hollow in the bone?', right: 'Blood, and then new bone from its walls', wrong: ['The cement', 'Gutta-percha'], why: 'The cement only closes the 3 mm cavity in the root.' },
  ],
  'wisdom-tooth': [
    { step: 1, ask: 'Which of these is no reason by itself to take out a wisdom tooth?', right: 'It is impacted', wrong: ['Repeated infection of the gum around it', 'It damages 37'], why: 'Decay, repeated infection, a cyst or damage to 37 are reasons; being impacted alone is not.' },
    { step: 1, ask: 'On the X-ray, what warns you that the nerve is close to the roots?', right: 'The white line of the canal is broken where the roots cross it', wrong: ['The roots look lighter than the crown', 'The canal runs far below the roots'], why: 'A darker root or a bend in the canal are warning signs too.' },
    { step: 2, ask: 'The lip is numb. May you cut?', right: 'Not yet: test the gum on both sides first', wrong: ['Yes, everything is numb', 'Yes, if the patient feels no pressure'], why: 'The cheek-side gum has its own nerve, the buccal nerve: the block does not reach it.' },
    { step: 3, ask: 'Which way does the cut run behind 37?', right: 'Backwards and outwards, to the cheek', wrong: ['Straight back', 'Towards the tongue'], why: 'The jaw turns outwards there. A straight cut leaves the bone and can reach the lingual nerve.' },
    { step: 5, ask: 'Why not use the air turbine?', right: 'Its air can blow into the tissue', wrong: ['It is too slow', 'It cannot cut bone'], why: 'That is a surgical emphysema. A surgical handpiece cooled with sterile saline is used.' },
    { step: 6, ask: 'How far does the bur cut through the tooth?', right: 'About three quarters, then the elevator breaks the rest', wrong: ['All the way through', 'Only through the enamel'], why: 'Drilling right through can injure the lingual nerve or the nerve in the canal.' },
    { step: 9, ask: 'What do you rinse the open socket with?', right: 'Sterile saline', wrong: ['Chlorhexidine', 'Hydrogen peroxide'], why: 'Two patients died of an allergic reaction after chlorhexidine was used in the socket.' },
    { step: 10, ask: 'Pain starts again after two days. What does it suggest?', right: 'A dry socket', wrong: ['The stitches are too loose', 'The anaesthetic is wearing off'], why: 'It typically starts one to four days after surgery, more often in smokers.' },
  ],
  'abscess-drainage': [
    { step: 1, ask: 'The patient has a swollen cheek and can hardly swallow. What do you do?', right: 'Send the patient to hospital at once', wrong: ['Prescribe an antibiotic and wait two days', 'Cut and drain in the chair'], why: 'Trouble swallowing or breathing means that the infection may be closing the airway. If breathing is hard, call an ambulance.' },
    { step: 2, ask: 'Where must the needle not go?', right: 'Through the swelling', wrong: ['Behind the last molar', 'To the inner side of the jaw'], why: 'A needle can carry the infection deeper, and the anaesthetic works badly in acidic tissue.' },
    { step: 3, ask: 'Which nerve must you think of if the cut is made further forward?', right: 'The mental nerve', wrong: ['The lingual nerve', 'The facial nerve'], why: 'It leaves the bone near the premolars and gives feeling to lip and chin.' },
    { step: 4, ask: 'How do you move the clamp?', right: 'In closed, open it, out open', wrong: ['In open, close it, out closed', 'Open and close it several times inside'], why: 'Closing it inside could grip a nerve or a vessel you cannot see.' },
    { step: 6, ask: 'What does the stitch do?', right: 'It holds the drain in place', wrong: ['It closes the cut', 'It stops the bleeding'], why: 'The cut must stay open so that pus can still run out.' },
    { step: 7, ask: 'The pus is out and the pain is gone. Is the treatment finished?', right: 'No, the tooth must still be treated', wrong: ['Yes, the body does the rest', 'Yes, if an antibiotic is given'], why: 'The dead pulp is the source. Without root canal treatment or extraction the abscess usually comes back.' },
  ],
  coronectomy: [
    { step: 1, ask: 'Which tooth is not suitable for a coronectomy?', right: 'One with infection or decay reaching the roots', wrong: ['One whose roots touch the nerve canal', 'One that is still covered by bone'], why: 'Roots that stay behind must be healthy. Roots close to the nerve are the reason to do it.' },
    ...BLOCK,
    { step: 5, ask: 'How far is the bone taken off?', right: 'As far as the neck of the tooth', wrong: ['As far as the tips of the roots', 'Until the nerve can be seen'], why: 'The bone round the roots is what keeps them still.' },
    { step: 6, ask: 'Why cut through the pulp chamber before you turn the elevator?', right: 'Force on a shallow cut loosens the roots', wrong: ['A shallow cut bleeds more', 'The elevator would not fit'], why: 'In a normal removal the roots should move; here they must not.' },
    { step: 7, ask: 'The roots move when the crown comes off. What now?', right: 'Take them out in the same operation', wrong: ['Leave them, they will settle', 'Fix them with a stitch'], why: 'Loose roots lose their blood supply and can become infected.' },
    { step: 8, ask: 'What must not be left on the stump?', right: 'Enamel', wrong: ['Dentin', 'The opened pulp'], why: 'Enamel disturbs the healing and is an avoidable reason for a second operation.' },
    { step: 9, ask: 'What do you put on the opened pulp?', right: 'Nothing', wrong: ['A root filling', 'A medicated dressing'], why: 'The pulp of a healthy root usually stays alive under the blood clot.' },
  ],
  'sectioned-molar': [
    { step: 1, ask: 'Forceps and elevator bring no progress. What is better than more force?', right: 'Divide the tooth between its roots', wrong: ['A bigger pair of forceps', 'A break of ten minutes'], why: 'Force on spreading roots breaks a root or the thin bone round it. Each half has its own way out.' },
    ...BLOCK,
    { step: 4, ask: 'Why does the cut stop short of the tongue side?', right: 'The gum and the lingual nerve lie there', wrong: ['The enamel is too hard there', 'The pulp must not be touched'], why: 'The thin wall that stays is broken with the elevator.' },
    { step: 5, ask: 'The two halves still move together. What does it mean?', right: 'The cut is not deep enough', wrong: ['The tooth is ready to come out', 'The elevator is too small'], why: 'Cut deeper. Forcing it breaks the crown off above the roots.' },
    { step: 6, ask: 'What must the elevator never rest on?', right: 'On 37', wrong: ['On the bone at the cheek side', 'In the groove of the tooth'], why: 'Levering on the neighbour can loosen it or break its filling. The thin bone on the tongue side is no support either.' },
    { step: 9, ask: 'What must be taken out of the mouth before the patient bites on gauze?', right: 'The gauze in front of the throat', wrong: ['The wall of bone between the roots', 'The clot'], why: 'It was laid there so that no piece could fall into the throat.' },
  ],
  'sinus-lift': [
    { step: 1, ask: 'The sinus is inflamed and its outlet blocked. What first?', right: 'Have the sinus treated', wrong: ['Lift the lining and rinse it', 'Use a longer implant'], why: 'A lift in a blocked or inflamed sinus invites infection of the graft.' },
    { step: 4, ask: 'Why is the window oval?', right: 'Sharp corners tear the lining', wrong: ['It bleeds less', 'The bur cuts only ovals'], why: 'The lining behind the bone is often only about a millimetre thick.' },
    { step: 5, ask: 'The elevator no longer feels bone. What is it touching?', right: 'The lining: it is about to tear', wrong: ['The implant', 'The root of 27'], why: 'The elevator always stays on the bone, its back to the lining.' },
    { step: 7, ask: 'Why is the inner side filled before the implant goes in?', right: 'The implant blocks the way to it', wrong: ['The graft hardens the implant', 'The lining would sink at once'], why: 'Some surgeons place the implant first; the inner side is then hard to reach.' },
    { step: 8, ask: 'The implant does not hold firmly in the 4 mm of bone. What now?', right: 'Take it out, complete the graft, place it after about 6 months', wrong: ['Leave it: the graft will hold it', 'Choose a thinner one and press it in'], why: 'A loose implant can wander into the sinus.' },
    { step: 10, ask: 'Which of these is an emergency?', right: 'Swelling round the eye with double vision', wrong: ['Some swelling of the cheek', 'A little blood from the nose'], why: 'Some swelling, bruising and a little blood are normal at first.' },
  ],
  'sinus-closure': [
    { step: 1, ask: 'The nose test shows no bubbles, but a piece of thin bone sticks to the root. What now?', right: 'Treat the sinus as open', wrong: ['All is well: send the patient home', 'Push a probe up to make sure'], why: 'The bone on the root is a sign in itself. The test can miss a hole, and a probe can make it bigger.' },
    { step: 3, ask: 'Why do the two cuts move apart as they go up?', right: 'A wide base feeds the edge of the flap with blood', wrong: ['The flap becomes longer', 'It saves stitches'], why: 'The blood comes in through the base. If the base is narrow, the edge can die.' },
    { step: 5, ask: 'The raised flap does not reach the palate. What holds it back?', right: 'The periosteum on its inner side', wrong: ['The muscle of the cheek', 'The side cuts are too long'], why: 'The periosteum does not stretch. One shallow cut across it lets the flap move.' },
    { step: 6, ask: 'You let go and the flap slides back. What now?', right: 'Cut the periosteum that still holds', wrong: ['Pull it over and stitch it tighter', 'Leave the hole open'], why: 'A flap under tension can open again.' },
    { step: 7, ask: 'Where must the line of stitches lie?', right: 'On bone', wrong: ['Over the middle of the hole', 'In the fold of the cheek'], why: 'Over the hole nothing supports the wound, and it can sink in and open.' },
    { step: 8, ask: 'What should the patient do when they must sneeze?', right: 'Sneeze with the mouth open', wrong: ['Hold the nose shut', 'Blow the nose first'], why: 'Pressure in the nose goes straight to the sinus and pushes on the flap from above.' },
  ],
};
