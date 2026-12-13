# GPS antenna comparison, 10 December 2026

Three antennas were tested at the same location. Testing the original patch with and without a metal plate gave four configurations. The team did not control orientation or satellite geometry across runs.

The CSV transcribes four NEO-6M diagnostic summaries recorded on 10 December. The comparison uses the 12:01 first helix run, 14:59 stock patch run, 15:06 patch on a metal plate and 23:19 second helix run (UTC+01:00). The earlier 23:17 acquisition check is excluded. Each row summarises one satellite in one run. Individual epochs were not preserved in these summaries.

The logger read GPGSV sentences. It retained the last available elevation and azimuth in degrees for each satellite, leaving unknown directions blank. It counted an empty signal field as zero. Mean C/N₀ in dB-Hz is the arithmetic mean of the recorded values in decibel units, rounded to one decimal. The peak column records the largest single value. The comparison table ranks the means, including satellites with partial records.

The sky plot uses the six satellites with both angles and all 60 reports in the 23:19 run. This selection is independent of which satellites the receiver used in a fix. Azimuth runs clockwise from north. Distance from the centre is proportional to zenith angle. The signal labels combine antenna response, propagation and receiver effects.

Regenerate both figure formats and print the table statistics with Python 3, NumPy and Matplotlib from the project root.

    python3 report/figures/gps-antenna/plot_pattern.py

The other panel is a separate calculation from Kraus, Antennas, 2nd edition, section 7-7, equations 3 and 4. It assumes four turns, spacing 0.23 wavelengths, a vertical axis and the increased-directivity phase condition. The plotted floor is −30 dB. The beamwidth calculation uses the unclipped curve. No signal measurements were fitted to it.
