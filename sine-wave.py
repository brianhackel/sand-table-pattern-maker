import math

W, H   = 200.0, 200.0   # canvas size
lam    = 40.0           # wavelength
A      = 4.0            # amplitude
p      = 12.0           # row pitch (must exceed the ball's track width)
dphi   = 1.3            # per-row phase advance (rad); 0 = parallel rows
S      = 64             # samples per wavelength
SA     = 24             # samples per U-turn

M      = p / 2                                   # margin for U-turn bulge
n_half = int((W - 2*M) // (lam/2))               # half-cycles per row
L      = n_half * lam / 2                        # row length: ends at zero crossings (before phase shift)
x0     = (W - L) / 2
K      = int((H - 2*A) // p) + 1                 # number of rows
y0     = (H - (K - 1)*p) / 2

def y(k, x):
    return y0 + k*p + A*math.sin(2*math.pi*(x - x0)/lam + k*dphi)

pts = []
N = n_half * S // 2 * 2 if False else int(n_half * S / 2)   # samples per row
for k in range(K):
    xs = [x0 + L*i/N for i in range(N + 1)]
    if k % 2: xs.reverse()
    pts += [(x, y(k, x)) for x in xs]
    if k < K - 1:
        xe  = xs[-1]
        ya, yb = y(k, xe), y(k + 1, xe)
        cy, r  = (ya + yb)/2, (yb - ya)/2
        sgn = 1 if k % 2 == 0 else -1            # bulge right on even rows, left on odd
        for j in range(1, SA):
            phi = -math.pi/2 + math.pi*j/SA
            pts.append((xe + sgn*r*math.cos(phi), cy + r*math.sin(phi)))

d = "M " + " L ".join(f"{x:.3f},{yy:.3f}" for x, yy in pts)
open("ocean.svg", "w").write(
    f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}">'
    f'<path d="{d}" fill="none" stroke="black"/></svg>')