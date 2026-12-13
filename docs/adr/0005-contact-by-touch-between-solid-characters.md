# Contact by touch between solid characters

Every character on the field is solid: character controllers collide with each other, so nobody passes through anybody, the Returner's own Blockers included, and the Returner has to find gaps. Contact (Bump, Tackle, Big Hit, Block) is detected when two characters' capsules come within a small touch distance, with strength measured as their closing speed along the line between their centres. This replaces v1's model, where character controllers ignored each other and contact was detected from overlap, which let the Returner run through a recovering Defender after a Bump. Kinematic capsules report no contact impulse in Rapier, so closing speed stays the measure of strength (see ADR 0003).

**Amended (v2.1):** a Defender's contact strength is the closing speed times his hit power (from his strength and speed Ratings), so harder hitters reach Tackle and Big Hit at lower closing speeds and knock the Returner further.
