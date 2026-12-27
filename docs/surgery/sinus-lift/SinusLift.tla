---- MODULE SinusLift ----
\* Generated from src/surgery (sinus-lift) by tools/surgery — do not edit by hand.
VARIABLES plan, anaesthesia, flap, window, lining, bed, graft, implant, healed
vars == <<plan, anaesthesia, flap, window, lining, bed, graft, implant, healed>>

TypeOK == plan \in {"none", "done"} /\ anaesthesia \in {"none", "given"} /\ flap \in {"closed", "raised", "sutured"} /\ window \in {"closed", "open"} /\ lining \in {"down", "raised"} /\ bed \in {"none", "full"} /\ graft \in {"none", "inner", "full"} /\ implant \in {"none", "placed"} /\ healed \in {"no", "yes"}
Init == plan = "none" /\ anaesthesia = "none" /\ flap = "closed" /\ window = "closed" /\ lining = "down" /\ bed = "none" /\ graft = "none" /\ implant = "none" /\ healed = "no"

Plan ==
  /\ plan = "none"
  /\ plan' = "done"
  /\ UNCHANGED <<anaesthesia, flap, window, lining, bed, graft, implant, healed>>
Anaesthetise ==
  /\ plan = "done" /\ anaesthesia = "none"
  /\ anaesthesia' = "given"
  /\ UNCHANGED <<plan, flap, window, lining, bed, graft, implant, healed>>
RaiseFlap ==
  /\ anaesthesia = "given" /\ flap = "closed"
  /\ flap' = "raised"
  /\ UNCHANGED <<plan, anaesthesia, window, lining, bed, graft, implant, healed>>
OpenWindow ==
  /\ flap = "raised" /\ window = "closed"
  /\ window' = "open"
  /\ UNCHANGED <<plan, anaesthesia, flap, lining, bed, graft, implant, healed>>
LiftLining ==
  /\ window = "open" /\ lining = "down"
  /\ lining' = "raised"
  /\ UNCHANGED <<plan, anaesthesia, flap, window, bed, graft, implant, healed>>
PrepareBed ==
  /\ lining = "raised" /\ bed = "none"
  /\ bed' = "full"
  /\ UNCHANGED <<plan, anaesthesia, flap, window, lining, graft, implant, healed>>
GraftInside ==
  /\ bed = "full" /\ graft = "none"
  /\ graft' = "inner"
  /\ UNCHANGED <<plan, anaesthesia, flap, window, lining, bed, implant, healed>>
PlaceImplant ==
  /\ bed = "full" /\ graft = "inner" /\ implant = "none"
  /\ implant' = "placed"
  /\ UNCHANGED <<plan, anaesthesia, flap, window, lining, bed, graft, healed>>
GraftOutside ==
  /\ implant = "placed" /\ graft = "inner"
  /\ graft' = "full"
  /\ UNCHANGED <<plan, anaesthesia, flap, window, lining, bed, implant, healed>>
Close ==
  /\ graft = "full" /\ flap = "raised"
  /\ flap' = "sutured"
  /\ UNCHANGED <<plan, anaesthesia, window, lining, bed, graft, implant, healed>>
Heal ==
  /\ flap = "sutured" /\ healed = "no"
  /\ healed' = "yes"
  /\ UNCHANGED <<plan, anaesthesia, flap, window, lining, bed, graft, implant>>

Done == healed = "yes" /\ UNCHANGED vars
Next == Plan \/ Anaesthetise \/ RaiseFlap \/ OpenWindow \/ LiftLining \/ PrepareBed \/ GraftInside \/ PlaceImplant \/ GraftOutside \/ Close \/ Heal \/ Done
Spec == Init /\ [][Next]_vars

\* Nothing is done before sinus, bone height and walls have been seen on a 3D scan
NoTreatmentWithoutPlan == (anaesthesia = "given") => (plan = "done")
\* Nothing is cut before the area is numb
NoCutWithoutAnaesthesia == (flap \in {"raised", "sutured"}) => (anaesthesia = "given")
\* The window is cut only in bone that has been laid bare
WindowUnderRaisedFlap == (window = "open") => (flap \in {"raised", "sutured"})
\* The lining is lifted only through the open window
LiningThroughWindow == (lining = "raised") => (window = "open")
\* The bed is drilled through to the sinus only once the lining has been lifted out of the way
NoDrillingUnderLowLining == (bed = "full") => (lining = "raised")
\* Graft goes only under a raised lining
GraftUnderRaisedLining == (graft \in {"inner", "full"}) => (lining = "raised")
\* The inner side is filled before the implant blocks the way to it
InnerGraftBeforeImplant == (implant = "placed") => (bed = "full" /\ graft \in {"inner", "full"})
\* The gum is closed only when implant and graft are complete
NoClosureBeforeGraft == (flap = "sutured") => (graft = "full" /\ implant = "placed")
====
