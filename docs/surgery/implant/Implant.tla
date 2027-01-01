---- MODULE Implant ----
\* Generated from src/surgery (implant) by tools/surgery — do not edit by hand.
VARIABLES plan, anaesthesia, flap, bed, implant, healed
vars == <<plan, anaesthesia, flap, bed, implant, healed>>

TypeOK == plan \in {"none", "done"} /\ anaesthesia \in {"none", "given"} /\ flap \in {"closed", "incised", "raised", "sutured"} /\ bed \in {"none", "pilot", "full"} /\ implant \in {"none", "placed", "capped"} /\ healed \in {"no", "crown"}
Init == plan = "none" /\ anaesthesia = "none" /\ flap = "closed" /\ bed = "none" /\ implant = "none" /\ healed = "no"

Plan ==
  /\ plan = "none"
  /\ plan' = "done"
  /\ UNCHANGED <<anaesthesia, flap, bed, implant, healed>>
Anaesthetise ==
  /\ plan = "done" /\ anaesthesia = "none"
  /\ anaesthesia' = "given"
  /\ UNCHANGED <<plan, flap, bed, implant, healed>>
Incise ==
  /\ anaesthesia = "given" /\ flap = "closed"
  /\ flap' = "incised"
  /\ UNCHANGED <<plan, anaesthesia, bed, implant, healed>>
RaiseFlap ==
  /\ flap = "incised"
  /\ flap' = "raised"
  /\ UNCHANGED <<plan, anaesthesia, bed, implant, healed>>
DrillPilot ==
  /\ flap = "raised" /\ bed = "none"
  /\ bed' = "pilot"
  /\ UNCHANGED <<plan, anaesthesia, flap, implant, healed>>
WidenBed ==
  /\ bed = "pilot"
  /\ bed' = "full"
  /\ UNCHANGED <<plan, anaesthesia, flap, implant, healed>>
PlaceImplant ==
  /\ bed = "full" /\ implant = "none"
  /\ implant' = "placed"
  /\ UNCHANGED <<plan, anaesthesia, flap, bed, healed>>
FitCap ==
  /\ implant = "placed" /\ flap = "raised"
  /\ implant' = "capped"
  /\ UNCHANGED <<plan, anaesthesia, flap, bed, healed>>
Close ==
  /\ implant = "capped" /\ flap = "raised"
  /\ flap' = "sutured"
  /\ UNCHANGED <<plan, anaesthesia, bed, implant, healed>>
FitCrown ==
  /\ flap = "sutured" /\ healed = "no"
  /\ healed' = "crown"
  /\ UNCHANGED <<plan, anaesthesia, flap, bed, implant>>

Done == healed = "crown" /\ UNCHANGED vars
Next == Plan \/ Anaesthetise \/ Incise \/ RaiseFlap \/ DrillPilot \/ WidenBed \/ PlaceImplant \/ FitCap \/ Close \/ FitCrown \/ Done
Spec == Init /\ [][Next]_vars

\* Nothing is done before the bone, the nerve and the neighbours have been measured on a scan
NoTreatmentWithoutPlan == (anaesthesia = "given") => (plan = "done")
\* Nothing is cut before the area is numb
NoCutWithoutAnaesthesia == (flap \in {"incised", "raised", "sutured"}) => (anaesthesia = "given")
\* In this operation the bone is drilled only under a raised flap, where it can be seen (drilling without a flap is a different technique)
DrillUnderRaisedFlap == (bed \in {"pilot", "full"}) => (flap \in {"raised", "sutured"})
\* The implant goes only into a fully prepared bed
ImplantOnlyInFinishedBed == (implant \in {"placed", "capped"}) => (bed = "full")
\* The gum is closed only once the implant carries its cap
NoClosureBeforeCap == (flap = "sutured") => (implant = "capped")
\* The crown follows only after the wound has been closed and has healed
NoCrownBeforeHealing == (healed = "crown") => (flap = "sutured" /\ implant = "capped")
====
