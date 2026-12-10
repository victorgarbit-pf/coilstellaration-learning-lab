/**
 * Vacuum permeability in T·m/A.
 *
 * We use the classical exact value 4π×10⁻⁷, which is also what DESC's docstring examples
 * use. Since the 2019 SI redefinition, μ0 is measured rather than exact; the CODATA 2018
 * value (1.25663706212e-6, used by `scipy.constants.mu_0` inside DESC's Biot–Savart
 * kernels) differs from 4π×10⁻⁷ by ~5.5e-10 relative — far below anything shown here.
 */
export const MU0 = 4 * Math.PI * 1e-7;

/** μ0 / 4π, the prefactor of the Biot–Savart law, in T·m/A. */
export const MU0_OVER_4PI = 1e-7;
