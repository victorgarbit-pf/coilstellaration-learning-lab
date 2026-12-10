/**
 * Step 3.0: the inverse problem, explained. Chapter 2 went from a coil to its field; coil design
 * goes the other way. No formula inverts Biot–Savart, so the inverse is solved by running the
 * forward law in a loop. Static flow graphs only; Step 3.1 runs the loop on a 2D example.
 */

import { Section } from "../../components/Controls";
import { InverseFlip, InverseLoop } from "../../components/InverseFlow";
import { NextStepButton, StepNav } from "../../components/NextStepButton";
import { Remember } from "../../components/Remember";

export function InverseProblemStep({ nav }: { nav: StepNav }) {
  return (
    <div className="split">
      <div className="viz">
        <InverseFlip />
        <p className="flow-caption">So the inverse is solved with the forward law, in a loop:</p>
        <InverseLoop feedback="Adjust the coil to lower the mismatch, and repeat." />
      </div>

      <aside className="panel">
        <header>
          <p className="eyebrow">Step 3.0</p>
          <h2>The inverse problem</h2>
          <p>
            In Chapter 2 you chose the coil and Biot–Savart gave you its field. Coil design goes the other way: a <b>target field</b>{" "}
            is given, and you must find the coil that makes it. That is the <b>inverse problem</b> of
            Biot–Savart. CoilStellaration's ML models solve it.
          </p>
        </header>

        <Section title="For a real stellarator">
          <p>
            A stellarator's target is not a whole field map but a plasma <b>boundary</b>: a closed surface that the magnetic
            field must not cross. The coils must make a field that runs along that surface everywhere.
          </p>
          <p>
            A boundary is an easier way to ask for a field: if the coils make a field that runs along the boundary
            everywhere, they have automatically made the target field inside it. Steps 3.2 and 3.3 show how that is
            measured.
          </p>
        </Section>

        <Remember>Coil design is the inverse problem: from the field you need to the coil that makes it, found by running Biot–Savart in a loop.</Remember>

        <NextStepButton {...nav} />
      </aside>
    </div>
  );
}
