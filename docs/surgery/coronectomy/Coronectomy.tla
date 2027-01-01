---- MODULE Coronectomy ----
\* Generated from src/surgery (coronectomy) by tools/surgery — do not edit by hand.
VARIABLES plan, anaesthesia, flap, bone, tooth, roots
vars == <<plan, anaesthesia, flap, bone, tooth, roots>>

TypeOK == plan \in {"none", "done"} /\ anaesthesia \in {"none", "given"} /\ flap \in {"closed", "incised", "raised", "sutured"} /\ bone \in {"intact", "removed"} /\ tooth \in {"inPlace", "sectioned", "crownOut", "trimmed"} /\ roots \in {"notChecked", "checked"}
Init == plan = "none" /\ anaesthesia = "none" /\ flap = "closed" /\ bone = "intact" /\ tooth = "inPlace" /\ roots = "notChecked"

Assess ==
  /\ plan = "none"
  /\ plan' = "done"
  /\ UNCHANGED <<anaesthesia, flap, bone, tooth, roots>>
Anaesthetise ==
  /\ plan = "done" /\ anaesthesia = "none"
  /\ anaesthesia' = "given"
  /\ UNCHANGED <<plan, flap, bone, tooth, roots>>
Incise ==
  /\ anaesthesia = "given" /\ flap = "closed"
  /\ flap' = "incised"
  /\ UNCHANGED <<plan, anaesthesia, bone, tooth, roots>>
RaiseFlap ==
  /\ flap = "incised"
  /\ flap' = "raised"
  /\ UNCHANGED <<plan, anaesthesia, bone, tooth, roots>>
RemoveBone ==
  /\ flap = "raised" /\ bone = "intact"
  /\ bone' = "removed"
  /\ UNCHANGED <<plan, anaesthesia, flap, tooth, roots>>
Section ==
  /\ bone = "removed" /\ tooth = "inPlace"
  /\ tooth' = "sectioned"
  /\ UNCHANGED <<plan, anaesthesia, flap, bone, roots>>
TakeOutCrown ==
  /\ tooth = "sectioned"
  /\ tooth' = "crownOut"
  /\ UNCHANGED <<plan, anaesthesia, flap, bone, roots>>
TrimRoots ==
  /\ tooth = "crownOut"
  /\ tooth' = "trimmed"
  /\ UNCHANGED <<plan, anaesthesia, flap, bone, roots>>
CheckRoots ==
  /\ tooth = "trimmed" /\ roots = "notChecked"
  /\ roots' = "checked"
  /\ UNCHANGED <<plan, anaesthesia, flap, bone, tooth>>
Close ==
  /\ roots = "checked" /\ flap = "raised"
  /\ flap' = "sutured"
  /\ UNCHANGED <<plan, anaesthesia, bone, tooth, roots>>

Done == flap = "sutured" /\ UNCHANGED vars
Next == Assess \/ Anaesthetise \/ Incise \/ RaiseFlap \/ RemoveBone \/ Section \/ TakeOutCrown \/ TrimRoots \/ CheckRoots \/ Close \/ Done
Spec == Init /\ [][Next]_vars

\* Nothing is done before the roots and the nerve have been studied on an X-ray and the patient has agreed, also to losing the roots if they come loose
NoTreatmentWithoutPlan == (anaesthesia = "given") => (plan = "done")
\* Nothing is cut before the area is numb
NoCutWithoutAnaesthesia == (flap \in {"incised", "raised", "sutured"}) => (anaesthesia = "given")
\* Bone is removed only under a raised flap
NoBoneWorkWithoutFlap == (bone = "removed") => (flap \in {"raised", "sutured"})
\* The tooth is cut only once the bone beside its neck is off
NoToothWorkWithoutAccess == (tooth \in {"sectioned", "crownOut", "trimmed"}) => (bone = "removed")
\* The roots are checked once they lie below the edge of the bone
CheckOnlyATrimmedStump == (roots = "checked") => (tooth = "trimmed")
\* The gum is never closed before it is certain that the roots sit firmly and no enamel is left
NoClosingOverUncheckedRoots == (flap = "sutured") => (tooth = "trimmed" /\ roots = "checked")
====
