---- MODULE Filling ----
\* Generated from src/surgery (filling) by tools/surgery — do not edit by hand.
VARIABLES plan, anaesthesia, isolation, cavity, bond, filling
vars == <<plan, anaesthesia, isolation, cavity, bond, filling>>

TypeOK == plan \in {"none", "done"} /\ anaesthesia \in {"none", "given"} /\ isolation \in {"none", "isolated"} /\ cavity \in {"caries", "prepared"} /\ bond \in {"none", "bonded"} /\ filling \in {"none", "placed", "finished"}
Init == plan = "none" /\ anaesthesia = "none" /\ isolation = "none" /\ cavity = "caries" /\ bond = "none" /\ filling = "none"

Assess ==
  /\ plan = "none"
  /\ plan' = "done"
  /\ UNCHANGED <<anaesthesia, isolation, cavity, bond, filling>>
Anaesthetise ==
  /\ plan = "done" /\ anaesthesia = "none"
  /\ anaesthesia' = "given"
  /\ UNCHANGED <<plan, isolation, cavity, bond, filling>>
Isolate ==
  /\ plan = "done" /\ isolation = "none"
  /\ isolation' = "isolated"
  /\ UNCHANGED <<plan, anaesthesia, cavity, bond, filling>>
Prepare ==
  /\ anaesthesia = "given" /\ isolation = "isolated" /\ cavity = "caries"
  /\ cavity' = "prepared"
  /\ UNCHANGED <<plan, anaesthesia, isolation, bond, filling>>
EtchBond ==
  /\ cavity = "prepared" /\ bond = "none"
  /\ bond' = "bonded"
  /\ UNCHANGED <<plan, anaesthesia, isolation, cavity, filling>>
Fill ==
  /\ bond = "bonded" /\ filling = "none"
  /\ filling' = "placed"
  /\ UNCHANGED <<plan, anaesthesia, isolation, cavity, bond>>
Finish ==
  /\ filling = "placed"
  /\ filling' = "finished"
  /\ isolation' = "none"
  /\ UNCHANGED <<plan, anaesthesia, cavity, bond>>

Done == filling = "finished" /\ UNCHANGED vars
Next == Assess \/ Anaesthetise \/ Isolate \/ Prepare \/ EtchBond \/ Fill \/ Finish \/ Done
Spec == Init /\ [][Next]_vars

\* Nothing is done before the caries has been assessed
NoTreatmentWithoutPlan == (anaesthesia = "given") => (plan = "done")
\* The tooth is only isolated for treatment once the caries has been assessed
NoIsolationWithoutPlan == (isolation = "isolated") => (plan = "done")
\* The cavity is only prepared once the tooth is numb
NoDrillingWithoutAnaesthesia == (cavity = "prepared") => (anaesthesia = "given")
\* The tooth is isolated before the cavity is opened (and stays isolated until the filling is in)
NoDrillingUnisolated == (cavity = "prepared" /\ filling = "none") => (isolation = "isolated")
\* Bonding only on a prepared, caries-free cavity
BondOnlyOnSoundTooth == (bond = "bonded") => (cavity = "prepared")
\* Composite only goes onto a bonded cavity
NoFillingWithoutBond == (filling \in {"placed", "finished"}) => (bond = "bonded")
====
