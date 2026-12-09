---- MODULE SimpleExtraction ----
\* Generated from src/surgery (simple-extraction) by tools/surgery — do not edit by hand.
VARIABLES plan, anaesthesia, gum, tooth, checked, socket
vars == <<plan, anaesthesia, gum, tooth, checked, socket>>

TypeOK == plan \in {"none", "done"} /\ anaesthesia \in {"none", "given"} /\ gum \in {"attached", "released"} /\ tooth \in {"firm", "loose", "out"} /\ checked \in {"no", "root", "socket"} /\ socket \in {"open", "gauze"}
Init == plan = "none" /\ anaesthesia = "none" /\ gum = "attached" /\ tooth = "firm" /\ checked = "no" /\ socket = "open"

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
Luxate ==
  /\ gum = "released" /\ tooth = "firm"
  /\ tooth' = "loose"
  /\ UNCHANGED <<plan, anaesthesia, gum, checked, socket>>
Deliver ==
  /\ tooth = "loose"
  /\ tooth' = "out"
  /\ UNCHANGED <<plan, anaesthesia, gum, checked, socket>>
CheckRoot ==
  /\ tooth = "out" /\ checked = "no"
  /\ checked' = "root"
  /\ UNCHANGED <<plan, anaesthesia, gum, tooth, socket>>
CheckSocket ==
  /\ checked = "root"
  /\ checked' = "socket"
  /\ UNCHANGED <<plan, anaesthesia, gum, tooth, socket>>
Gauze ==
  /\ checked = "socket" /\ socket = "open"
  /\ socket' = "gauze"
  /\ UNCHANGED <<plan, anaesthesia, gum, tooth, checked>>

Done == socket = "gauze" /\ UNCHANGED vars
Next == Assess \/ Anaesthetise \/ ReleaseGum \/ Luxate \/ Deliver \/ CheckRoot \/ CheckSocket \/ Gauze \/ Done
Spec == Init /\ [][Next]_vars

\* Nothing is done before the tooth and its roots have been assessed
NoTreatmentWithoutPlan == (anaesthesia = "given") => (plan = "done")
\* The gum is only released once the area is numb
NoCutWithoutAnaesthesia == (gum = "released") => (anaesthesia = "given")
\* The tooth is only loosened or pulled once the gum around its neck is released (otherwise the gum tears)
NoForceOnAttachedGum == (tooth \in {"loose", "out"}) => (gum = "released")
\* The root and the socket are checked once the tooth is out
CheckOnlyWhenOut == (checked \in {"root", "socket"}) => (tooth = "out")
\* Gauze goes on only after the root has been checked complete and the socket inspected
NoGauzeBeforeCheck == (socket = "gauze") => (checked = "socket")
====
