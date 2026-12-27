---- MODULE SectionedMolar ----
\* Generated from src/surgery (sectioned-molar) by tools/surgery — do not edit by hand.
VARIABLES plan, anaesthesia, gum, tooth, checked, socket
vars == <<plan, anaesthesia, gum, tooth, checked, socket>>

TypeOK == plan \in {"none", "done"} /\ anaesthesia \in {"none", "given"} /\ gum \in {"attached", "released"} /\ tooth \in {"whole", "cut", "split", "backOut", "out"} /\ checked \in {"no", "roots", "socket"} /\ socket \in {"open", "gauze"}
Init == plan = "none" /\ anaesthesia = "none" /\ gum = "attached" /\ tooth = "whole" /\ checked = "no" /\ socket = "open"

Assess ==
  /\ plan = "none"
  /\ plan' = "done"
  /\ UNCHANGED <<anaesthesia, gum, tooth, checked, socket>>
Anaesthetise ==
  /\ plan = "done" /\ anaesthesia = "none"
  /\ anaesthesia' = "given"
  /\ UNCHANGED <<plan, gum, tooth, checked, socket>>
ReleaseGum ==
  /\ anaesthesia = "given" /\ gum = "attached"
  /\ gum' = "released"
  /\ UNCHANGED <<plan, anaesthesia, tooth, checked, socket>>
CutTooth ==
  /\ gum = "released" /\ tooth = "whole"
  /\ tooth' = "cut"
  /\ UNCHANGED <<plan, anaesthesia, gum, checked, socket>>
Split ==
  /\ tooth = "cut"
  /\ tooth' = "split"
  /\ UNCHANGED <<plan, anaesthesia, gum, checked, socket>>
TakeOutBackHalf ==
  /\ tooth = "split"
  /\ tooth' = "backOut"
  /\ UNCHANGED <<plan, anaesthesia, gum, checked, socket>>
TakeOutFrontHalf ==
  /\ tooth = "backOut"
  /\ tooth' = "out"
  /\ UNCHANGED <<plan, anaesthesia, gum, checked, socket>>
CheckRoots ==
  /\ tooth = "out" /\ checked = "no"
  /\ checked' = "roots"
  /\ UNCHANGED <<plan, anaesthesia, gum, tooth, socket>>
CheckSocket ==
  /\ checked = "roots"
  /\ checked' = "socket"
  /\ UNCHANGED <<plan, anaesthesia, gum, tooth, socket>>
Gauze ==
  /\ checked = "socket" /\ socket = "open"
  /\ socket' = "gauze"
  /\ UNCHANGED <<plan, anaesthesia, gum, tooth, checked>>

Done == socket = "gauze" /\ UNCHANGED vars
Next == Assess \/ Anaesthetise \/ ReleaseGum \/ CutTooth \/ Split \/ TakeOutBackHalf \/ TakeOutFrontHalf \/ CheckRoots \/ CheckSocket \/ Gauze \/ Done
Spec == Init /\ [][Next]_vars

\* Nothing is done before the roots have been studied on an X-ray and the patient has agreed
NoTreatmentWithoutPlan == (anaesthesia = "given") => (plan = "done")
\* The gum is only released once the area is numb
NoCutWithoutAnaesthesia == (gum = "released") => (anaesthesia = "given")
\* The tooth is only cut or moved once the gum round its neck is released (otherwise the gum tears)
NoWorkOnAttachedGum == (tooth \in {"cut", "split", "backOut", "out"}) => (gum = "released")
\* Roots and socket are checked once both halves are out
CheckOnlyWhenOut == (checked \in {"roots", "socket"}) => (tooth = "out")
\* Gauze goes on only after both root tips have been seen and the socket has been inspected
NoGauzeBeforeCheck == (socket = "gauze") => (checked = "socket")
====
