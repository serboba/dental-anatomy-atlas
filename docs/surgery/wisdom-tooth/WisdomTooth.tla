---- MODULE WisdomTooth ----
\* Generated from src/surgery (wisdom-tooth) by tools/surgery — do not edit by hand.
VARIABLES plan, anaesthesia, flap, bone, tooth, socket
vars == <<plan, anaesthesia, flap, bone, tooth, socket>>

TypeOK == plan \in {"none", "done"} /\ anaesthesia \in {"none", "given"} /\ flap \in {"closed", "incised", "raised", "sutured"} /\ bone \in {"intact", "removed"} /\ tooth \in {"inPlace", "sectioned", "crownOut", "out"} /\ socket \in {"notCleaned", "cleaned"}
Init == plan = "none" /\ anaesthesia = "none" /\ flap = "closed" /\ bone = "intact" /\ tooth = "inPlace" /\ socket = "notCleaned"

Assess ==
  /\ plan = "none"
  /\ plan' = "done"
  /\ UNCHANGED <<anaesthesia, flap, bone, tooth, socket>>
Anaesthetise ==
  /\ plan = "done" /\ anaesthesia = "none"
  /\ anaesthesia' = "given"
  /\ UNCHANGED <<plan, flap, bone, tooth, socket>>
Incise ==
  /\ anaesthesia = "given" /\ flap = "closed"
  /\ flap' = "incised"
  /\ UNCHANGED <<plan, anaesthesia, bone, tooth, socket>>
RaiseFlap ==
  /\ flap = "incised"
  /\ flap' = "raised"
  /\ UNCHANGED <<plan, anaesthesia, bone, tooth, socket>>
RemoveBone ==
  /\ flap = "raised" /\ bone = "intact"
  /\ bone' = "removed"
  /\ UNCHANGED <<plan, anaesthesia, flap, tooth, socket>>
Section ==
  /\ bone = "removed" /\ tooth = "inPlace"
  /\ tooth' = "sectioned"
  /\ UNCHANGED <<plan, anaesthesia, flap, bone, socket>>
TakeOutCrown ==
  /\ tooth = "sectioned"
  /\ tooth' = "crownOut"
  /\ UNCHANGED <<plan, anaesthesia, flap, bone, socket>>
TakeOutRoots ==
  /\ tooth = "crownOut"
  /\ tooth' = "out"
  /\ UNCHANGED <<plan, anaesthesia, flap, bone, socket>>
CleanSocket ==
  /\ tooth = "out" /\ socket = "notCleaned"
  /\ socket' = "cleaned"
  /\ UNCHANGED <<plan, anaesthesia, flap, bone, tooth>>
Close ==
  /\ socket = "cleaned" /\ flap = "raised"
  /\ flap' = "sutured"
  /\ UNCHANGED <<plan, anaesthesia, bone, tooth, socket>>

Done == flap = "sutured" /\ UNCHANGED vars
Next == Assess \/ Anaesthetise \/ Incise \/ RaiseFlap \/ RemoveBone \/ Section \/ TakeOutCrown \/ TakeOutRoots \/ CleanSocket \/ Close \/ Done
Spec == Init /\ [][Next]_vars

\* Nothing is done before the tooth and the nerve below it have been studied on an X-ray and the patient has agreed
NoTreatmentWithoutPlan == (anaesthesia = "given") => (plan = "done")
\* Nothing is cut before the area is numb
NoCutWithoutAnaesthesia == (flap \in {"incised", "raised", "sutured"}) => (anaesthesia = "given")
\* Bone is removed only under a raised flap
NoBoneWorkWithoutFlap == (bone = "removed") => (flap \in {"raised", "sutured"})
\* The tooth is cut only once the bone over its crown is off
NoToothWorkWithoutAccess == (tooth \in {"sectioned", "crownOut", "out"}) => (bone = "removed")
\* The socket is cleaned once every piece of the tooth is out
CleanOnlyAnEmptySocket == (socket = "cleaned") => (tooth = "out")
\* The gum is never closed over a socket that has not been cleaned
NoClosingOverAnUncleanedSocket == (flap = "sutured") => (tooth = "out" /\ socket = "cleaned")
====
