# Random Number Generator

A Chrome extension (Manifest V3) that injects a floating modal on the active tab to generate cryptographically secure random numbers with deduplication and history.

Clicking the toolbar icon toggles the modal on and off.

## Installation

1. Open Chrome and navigate to `chrome://extensions`.
2. Enable **Developer mode** via the toggle switch in the top right corner.
3. Click **Load unpacked**.
4. Select the `number-generator` folder:
   ```
   /Users/stanleytan/Documents/technical/github/extensions/number-generator
   ```

## Usage

- **Toggle Modal**: Click the toolbar extension icon to open or close the generator.
- **Generate**: Click the **Generate** button, or press <kbd>Space</kbd> / <kbd>Enter</kbd> (when not focused on the Digits input).
- **Auto-copy**: Every newly generated number is automatically copied to your clipboard.
- **Manual Copy**: Click **Copy** to re-copy the current number.
- **Adjust Length**: Change the **Digits** input (range 1–30, default 8).
- **History**: View the last 20 generated numbers. Click any entry to copy its raw digits.
- **Clear**: Empties the visible history and resets the deduplication pool.
- **Close**: Click the **×** button or press <kbd>Esc</kbd>.

## Cryptographic Randomness & Deduplication

### Why `crypto.getRandomValues` instead of `Math.random`?
Standard JavaScript `Math.random()` relies on a pseudo-random number generator (PRNG like xorshift128+) that is deterministic, not cryptographically secure, and prone to statistical artifacts and predictability.

In contrast, `crypto.getRandomValues` taps directly into the operating system's cryptographic entropy source (CSPRNG), providing true unpredictability suitable for security tokens, keys, and unbiased simulation.

### Unbiased Rejection Sampling
Extracting decimal digits (0–9) from random bytes (0–255) using simple modulo (`byte % 10`) introduces **modulo bias**:
- $256$ is not evenly divisible by $10$ ($256 = 10 \times 25 + 6$).
- The first 6 digits ($0\dots5$) would appear with probability $\frac{26}{256} \approx 10.16\%$, while digits $6\dots9$ would appear with probability $\frac{25}{256} \approx 9.77\%$.

To eliminate this bias, this extension employs **rejection sampling**: any random byte $\ge 250$ is discarded and redrawn. The accepted range $[0, 249]$ contains exactly 25 instances of each digit $0\dots9$, guaranteeing an exact uniform distribution of $\frac{25}{250} = 10.00\%$ per digit.

### Why In-Memory Deduplication?
For an 8-digit number, there are $10^8 = 100,000,000$ (100 million) possible outcomes.

By the **Birthday Paradox**, the probability of at least one collision reaches $\approx 50\%$ after approximately:
$$\sqrt{2 \times 10^8 \times \ln 2} \approx 11,774\text{ draws}$$

Even after just a few hundred draws, the chance of generating an accidental duplicate is non-negligible. The extension maintains an in-memory `Set` of all numbers drawn during the tab session. If a drawn number already exists in the set, it re-rolls up to 1,000 times before declaring the pool exhausted.
