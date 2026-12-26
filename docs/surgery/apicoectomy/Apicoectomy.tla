---- MODULE Apicoectomy ----
\* Generated from src/surgery (apicoectomy) by tools/surgery — do not edit by hand.
VARIABLES plan, anaesthesia, flap, bone, lesion, root, cavity
vars == <<plan, anaesthesia, flap, bone, lesion, root, cavity>>

TypeOK == plan \in {"none", "done"} /\ anaesthesia \in {"none", "given"} /\ flap \in {"closed", "incised", "raised", "sutured"} /\ bone \in {"closed", "open"} /\ lesion \in {"present", "removed"} /\ root \in {"whole", "cut"} /\ cavity \in {"none", "prepared", "filled"}
Init == plan = "none" /\ anaesthesia = "none" /\ flap = "closed" /\ bone = "closed" /\ lesion = "present" /\ root = "whole" /\ cavity = "none"

Plan ==
  /\ plan = "none"
  /\ plan' = "done"
  /\ UNCHANGED <<anaesthesia, flap, bone, lesion, root, cavity>>
Anaesthetise ==
  /\ plan = "done" /\ anaesthesia = "none"
  /\ anaesthesia' = "given"
  /\ UNCHANGED <<plan, flap, bone, lesion, root, cavity>>
Incise ==
  /\ anaesthesia = "given" /\ flap = "closed"
  /\ flap' = "incised"
  /\ UNCHANGED <<plan, anaesthesia, bone, lesion, root, cavity>>
RaiseFlap ==
  /\ flap = "incised"
  /\ flap' = "raised"
  /\ UNCHANGED <<plan, anaesthesia, bone, lesion, root, cavity>>
OpenBone ==
  /\ flap = "raised" /\ bone = "closed"
  /\ bone' = "open"
  /\ UNCHANGED <<plan, anaesthesia, flap, lesion, root, cavity>>
Curette ==
  /\ bone = "open" /\ lesion = "present"
  /\ lesion' = "removed"
  /\ UNCHANGED <<plan, anaesthesia, flap, bone, root, cavity>>
ResectTip ==
  /\ lesion = "removed" /\ root = "whole"
  /\ root' = "cut"
  /\ UNCHANGED <<plan, anaesthesia, flap, bone, lesion, cavity>>
PrepareRootEnd ==
  /\ root = "cut" /\ cavity = "none"
  /\ cavity' = "prepared"
  /\ UNCHANGED <<plan, anaesthesia, flap, bone, lesion, root>>
FillRootEnd ==
  /\ cavity = "prepared"
  /\ cavity' = "filled"
  /\ UNCHANGED <<plan, anaesthesia, flap, bone, lesion, root>>
Close ==
  /\ cavity = "filled" /\ flap = "raised"
  /\ flap' = "sutured"
  /\ UNCHANGED <<plan, anaesthesia, bone, lesion, root, cavity>>

Done == flap = "sutured" /\ UNCHANGED vars
Next == Plan \/ Anaesthetise \/ Incise \/ RaiseFlap \/ OpenBone \/ Curette \/ ResectTip \/ PrepareRootEnd \/ FillRootEnd \/ Close \/ Done
Spec == Init /\ [][Next]_vars

\* Nothing is done before root tip, bone and neighbours have been studied on an X-ray or 3D scan
NoTreatmentWithoutPlan == (anaesthesia = "given") => (plan = "done")
\* Nothing is cut before the area is numb
NoCutWithoutAnaesthesia == (flap \in {"incised", "raised", "sutured"}) => (anaesthesia = "given")
\* Bone is removed only under a raised flap
WindowUnderRaisedFlap == (bone = "open") => (flap \in {"raised", "sutured"})
\* The inflamed tissue is removed only through the open window
ScrapeThroughWindow == (lesion = "removed") => (bone = "open")
\* The root is cut only once its tip lies free and can be seen
CutOnlyAVisibleTip == (root = "cut") => (lesion = "removed")
\* The root end is hollowed out only after the tip has been cut off
CavityInCutRoot == (cavity \in {"prepared", "filled"}) => (root = "cut")
\* The gum is never closed over an unsealed root end
NoClosureOverOpenCanal == (flap = "sutured") => (cavity = "filled")
====
