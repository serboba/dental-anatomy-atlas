---- MODULE ThirdMolar ----
\* Generated from src/surgery (third-molar) by tools/surgery — do not edit by hand.
VARIABLES plan, anaesthesia, flap, bone, tooth, socket
vars == <<plan, anaesthesia, flap, bone, tooth, socket>>

TypeOK == plan \in {"none", "done"} /\ anaesthesia \in {"none", "given"} /\ flap \in {"closed", "incised", "raised", "sutured"} /\ bone \in {"intact", "removed"} /\ tooth \in {"inPlace", "sectioned", "out"} /\ socket \in {"notCleaned", "cleaned"}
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
ElevateWhole ==
  /\ bone = "removed" /\ tooth = "inPlace"
  /\ tooth' = "out"
  /\ UNCHANGED <<plan, anaesthesia, flap, bone, socket>>
Deliver ==
  /\ tooth = "sectioned"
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
Next == Assess \/ Anaesthetise \/ Incise \/ RaiseFlap \/ RemoveBone \/ Section \/ ElevateWhole \/ Deliver \/ CleanSocket \/ Close \/ Done
Spec == Init /\ [][Next]_vars

\* Nothing is done before the tooth and its nerve risk have been assessed
NoTreatmentWithoutPlan == (anaesthesia = "given") => (plan = "done")
\* No incision before the area is numb
NoCutWithoutAnaesthesia == (flap \in {"incised", "raised", "sutured"}) => (anaesthesia = "given")
\* Bone is only removed under a raised flap
NoBoneWorkWithoutFlap == (bone = "removed") => (flap \in {"raised", "sutured"})
\* The tooth is only sectioned or elevated once the bone over it is removed
NoToothWorkWithoutAccess == (tooth \in {"sectioned", "out"}) => (bone = "removed")
\* The flap is only sutured once the tooth is out and the socket cleaned
NoClosingOverAnUncleanedSocket == (flap = "sutured") => (tooth = "out" /\ socket = "cleaned")
====
