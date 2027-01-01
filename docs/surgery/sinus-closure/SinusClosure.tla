---- MODULE SinusClosure ----
\* Generated from src/surgery (sinus-closure) by tools/surgery — do not edit by hand.
VARIABLES plan, anaesthesia, flap, advice
vars == <<plan, anaesthesia, flap, advice>>

TypeOK == plan \in {"none", "done"} /\ anaesthesia \in {"none", "given"} /\ flap \in {"attached", "cut", "raised", "loosened", "drawn", "stitched"} /\ advice \in {"none", "given"}
Init == plan = "none" /\ anaesthesia = "none" /\ flap = "attached" /\ advice = "none"

Recognise ==
  /\ plan = "none"
  /\ plan' = "done"
  /\ UNCHANGED <<anaesthesia, flap, advice>>
Anaesthetise ==
  /\ plan = "done" /\ anaesthesia = "none"
  /\ anaesthesia' = "given"
  /\ UNCHANGED <<plan, flap, advice>>
Incise ==
  /\ anaesthesia = "given" /\ flap = "attached"
  /\ flap' = "cut"
  /\ UNCHANGED <<plan, anaesthesia, advice>>
RaiseFlap ==
  /\ flap = "cut"
  /\ flap' = "raised"
  /\ UNCHANGED <<plan, anaesthesia, advice>>
CutPeriosteum ==
  /\ flap = "raised"
  /\ flap' = "loosened"
  /\ UNCHANGED <<plan, anaesthesia, advice>>
DrawOver ==
  /\ flap = "loosened"
  /\ flap' = "drawn"
  /\ UNCHANGED <<plan, anaesthesia, advice>>
Stitch ==
  /\ flap = "drawn"
  /\ flap' = "stitched"
  /\ UNCHANGED <<plan, anaesthesia, advice>>
ExplainRules ==
  /\ flap = "stitched" /\ advice = "none"
  /\ advice' = "given"
  /\ UNCHANGED <<plan, anaesthesia, flap>>

Done == advice = "given" /\ UNCHANGED vars
Next == Recognise \/ Anaesthetise \/ Incise \/ RaiseFlap \/ CutPeriosteum \/ DrawOver \/ Stitch \/ ExplainRules \/ Done
Spec == Init /\ [][Next]_vars

\* Nothing is done before the hole has been recognised and a diseased sinus ruled out
NoTreatmentWithoutPlan == (anaesthesia = "given") => (plan = "done")
\* The gum is only cut once the area is numb
NoCutWithoutAnaesthesia == (flap \in {"cut", "raised", "loosened", "drawn", "stitched"}) => (anaesthesia = "given")
\* The patient only goes home after the hole is closed and the rules for the nose are explained
NoEndWithoutAdvice == (advice = "given") => (flap = "stitched")
====
