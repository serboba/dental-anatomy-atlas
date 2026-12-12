---- MODULE CaldwellLuc ----
\* Generated from src/surgery (caldwell-luc) by tools/surgery — do not edit by hand.
VARIABLES plan, anaesthesia, flap, window, root
vars == <<plan, anaesthesia, flap, window, root>>

TypeOK == plan \in {"none", "done"} /\ anaesthesia \in {"none", "given"} /\ flap \in {"closed", "incised", "raised", "sutured"} /\ window \in {"closed", "open"} /\ root \in {"inSinus", "removed"}
Init == plan = "none" /\ anaesthesia = "none" /\ flap = "closed" /\ window = "closed" /\ root = "inSinus"

Locate ==
  /\ plan = "none"
  /\ plan' = "done"
  /\ UNCHANGED <<anaesthesia, flap, window, root>>
Anaesthetise ==
  /\ plan = "done" /\ anaesthesia = "none"
  /\ anaesthesia' = "given"
  /\ UNCHANGED <<plan, flap, window, root>>
Incise ==
  /\ anaesthesia = "given" /\ flap = "closed"
  /\ flap' = "incised"
  /\ UNCHANGED <<plan, anaesthesia, window, root>>
RaiseFlap ==
  /\ flap = "incised"
  /\ flap' = "raised"
  /\ UNCHANGED <<plan, anaesthesia, window, root>>
OpenWindow ==
  /\ flap = "raised" /\ window = "closed"
  /\ window' = "open"
  /\ UNCHANGED <<plan, anaesthesia, flap, root>>
Retrieve ==
  /\ window = "open" /\ root = "inSinus"
  /\ root' = "removed"
  /\ UNCHANGED <<plan, anaesthesia, flap, window>>
Close ==
  /\ root = "removed" /\ flap = "raised"
  /\ flap' = "sutured"
  /\ UNCHANGED <<plan, anaesthesia, window, root>>

Done == flap = "sutured" /\ UNCHANGED vars
Next == Locate \/ Anaesthetise \/ Incise \/ RaiseFlap \/ OpenWindow \/ Retrieve \/ Close \/ Done
Spec == Init /\ [][Next]_vars

\* Nothing is done before the root tip has been located on a 3D scan
NoTreatmentWithoutImaging == (anaesthesia = "given") => (plan = "done")
\* Nothing is cut before the root tip has been located on a 3D scan
NoSurgeryWithoutImaging == (flap \in {"incised", "raised", "sutured"}) => (plan = "done")
\* Nothing is cut before the area is anaesthetised
NoCutWithoutAnaesthesia == (flap \in {"incised", "raised", "sutured"}) => (anaesthesia = "given")
\* Bone is removed only under a raised flap
WindowUnderRaisedFlap == (window = "open") => (flap \in {"raised", "sutured"})
\* The root tip is retrieved only through the bony window
RetrieveThroughWindow == (root = "removed") => (window = "open")
\* The wound is never closed with the root tip still in the sinus
NoClosureOverRoot == (flap = "sutured") => (root = "removed")
====
