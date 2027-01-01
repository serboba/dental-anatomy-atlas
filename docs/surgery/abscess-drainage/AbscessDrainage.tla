---- MODULE AbscessDrainage ----
\* Generated from src/surgery (abscess-drainage) by tools/surgery — do not edit by hand.
VARIABLES plan, anaesthesia, pus, drain, tooth
vars == <<plan, anaesthesia, pus, drain, tooth>>

TypeOK == plan \in {"none", "done"} /\ anaesthesia \in {"none", "given"} /\ pus \in {"closed", "cut", "opened", "rinsed"} /\ drain \in {"none", "fixed"} /\ tooth \in {"infected", "treated"}
Init == plan = "none" /\ anaesthesia = "none" /\ pus = "closed" /\ drain = "none" /\ tooth = "infected"

Assess ==
  /\ plan = "none"
  /\ plan' = "done"
  /\ UNCHANGED <<anaesthesia, pus, drain, tooth>>
Anaesthetise ==
  /\ plan = "done" /\ anaesthesia = "none"
  /\ anaesthesia' = "given"
  /\ UNCHANGED <<plan, pus, drain, tooth>>
Incise ==
  /\ anaesthesia = "given" /\ pus = "closed"
  /\ pus' = "cut"
  /\ UNCHANGED <<plan, anaesthesia, drain, tooth>>
OpenBluntly ==
  /\ pus = "cut"
  /\ pus' = "opened"
  /\ UNCHANGED <<plan, anaesthesia, drain, tooth>>
Rinse ==
  /\ pus = "opened"
  /\ pus' = "rinsed"
  /\ UNCHANGED <<plan, anaesthesia, drain, tooth>>
PlaceDrain ==
  /\ pus = "rinsed" /\ drain = "none"
  /\ drain' = "fixed"
  /\ UNCHANGED <<plan, anaesthesia, pus, tooth>>
TreatTheCause ==
  /\ drain = "fixed" /\ tooth = "infected"
  /\ tooth' = "treated"
  /\ UNCHANGED <<plan, anaesthesia, pus, drain>>

Done == tooth = "treated" /\ UNCHANGED vars
Next == Assess \/ Anaesthetise \/ Incise \/ OpenBluntly \/ Rinse \/ PlaceDrain \/ TreatTheCause \/ Done
Spec == Init /\ [][Next]_vars

\* Nothing is done before danger signs have been ruled out and the tooth that causes it has been found
NoTreatmentWithoutPlan == (anaesthesia = "given") => (plan = "done")
\* The lining of the mouth is only cut once the area is numb
NoCutWithoutAnaesthesia == (pus \in {"cut", "opened", "rinsed"}) => (anaesthesia = "given")
\* The drain goes in only after the abscess has been opened bluntly and rinsed
NoDrainInAnUnopenedAbscess == (drain = "fixed") => (pus = "rinsed")
\* In this walkthrough the tooth is treated after the pus has been let out
NoEndWithoutTreatingTheTooth == (tooth = "treated") => (drain = "fixed")
====
