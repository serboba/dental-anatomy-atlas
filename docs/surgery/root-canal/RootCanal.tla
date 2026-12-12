---- MODULE RootCanal ----
\* Generated from src/surgery (root-canal) by tools/surgery — do not edit by hand.
VARIABLES plan, anaesthesia, dam, access, length, canals
vars == <<plan, anaesthesia, dam, access, length, canals>>

TypeOK == plan \in {"none", "done"} /\ anaesthesia \in {"none", "given"} /\ dam \in {"none", "on"} /\ access \in {"closed", "open", "sealed"} /\ length \in {"unknown", "measured"} /\ canals \in {"pulp", "shaped", "filled"}
Init == plan = "none" /\ anaesthesia = "none" /\ dam = "none" /\ access = "closed" /\ length = "unknown" /\ canals = "pulp"

Assess ==
  /\ plan = "none"
  /\ plan' = "done"
  /\ UNCHANGED <<anaesthesia, dam, access, length, canals>>
Anaesthetise ==
  /\ plan = "done" /\ anaesthesia = "none"
  /\ anaesthesia' = "given"
  /\ UNCHANGED <<plan, dam, access, length, canals>>
Isolate ==
  /\ plan = "done" /\ dam = "none"
  /\ dam' = "on"
  /\ UNCHANGED <<plan, anaesthesia, access, length, canals>>
Access ==
  /\ anaesthesia = "given" /\ dam = "on" /\ access = "closed"
  /\ access' = "open"
  /\ UNCHANGED <<plan, anaesthesia, dam, length, canals>>
MeasureLength ==
  /\ access = "open" /\ length = "unknown"
  /\ length' = "measured"
  /\ UNCHANGED <<plan, anaesthesia, dam, access, canals>>
Shape ==
  /\ length = "measured" /\ canals = "pulp"
  /\ canals' = "shaped"
  /\ UNCHANGED <<plan, anaesthesia, dam, access, length>>
Obturate ==
  /\ canals = "shaped"
  /\ canals' = "filled"
  /\ UNCHANGED <<plan, anaesthesia, dam, access, length>>
Seal ==
  /\ canals = "filled" /\ access = "open"
  /\ access' = "sealed"
  /\ dam' = "none"
  /\ UNCHANGED <<plan, anaesthesia, length, canals>>

Done == access = "sealed" /\ UNCHANGED vars
Next == Assess \/ Anaesthetise \/ Isolate \/ Access \/ MeasureLength \/ Shape \/ Obturate \/ Seal \/ Done
Spec == Init /\ [][Next]_vars

\* Nothing is done before the diagnosis and the radiograph
NoTreatmentWithoutPlan == (anaesthesia = "given") => (plan = "done")
\* The rubber dam goes on only for a planned treatment
NoDamWithoutPlan == (dam = "on") => (plan = "done")
\* The pulp chamber is opened only once the tooth is numb
NoAccessWithoutAnaesthesia == (access \in {"open", "sealed"}) => (anaesthesia = "given")
\* The rubber dam is on whenever the pulp chamber is open (no saliva, no swallowed files or irrigant)
DamWhileOpen == (access = "open") => (dam = "on")
\* Canals are measured only through an open access cavity
LengthThroughAccess == (length = "measured") => (access \in {"open", "sealed"})
\* The canals are shaped only to a measured working length
NoShapingWithoutLength == (canals \in {"shaped", "filled"}) => (length = "measured")
\* The access is sealed only over filled canals
SealOnlyFilled == (access = "sealed") => (canals = "filled")
====
