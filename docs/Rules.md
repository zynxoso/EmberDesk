# Evidence and thresholds

[src/rules.rs](../src/rules.rs) evaluates collected evidence. Review the raw provider table before changing anything. Each rule yields an ID within its result set, confidence, observation, expected condition, impact, possible explanation and investigation step. IDs are positional, so compare the observation across scans. No health score is used.

|Condition|Interpretation|
|---|---|
|Free below configured share, default 10%|Medium. High below 5%, critical below 1 GiB within the threshold. Fixed volumes only.|
|Physical storage warning or unhealthy|High, prioritize data preservation.|
|CPU at or above configured level, default 90%, or RAM at least 90%, for 10 consecutive readings|Medium. Two-second samples while visible. A gap over five seconds resets rule history.|
|No up link, link-local IPv4|Medium. Consider intentional offline operation and other routes.|
|No gateway on active links, failed gateway echo|Low. Filtering, VPN or isolated network can explain this.|
|Restart marker, stopped non-disabled spooler, offline printer or unlicensed product record|Low. Confirm applicability and pending work.|
|Present PnP device with nonzero code|Medium except code 22, informational. Codes 10, 28, 31 and 43 receive specific descriptions.|
|Stopped automatic service with exit other than 0 or 1077|Medium. Check service dependencies and event time.|
|At least 2 failed records among 10 latest updates|Medium. Check for subsequent success.|
|At least 3 errors sharing log, provider and ID in the retained window|Low historical signal. Group count covers the retained sample. The time filter uses the latest group timestamp.|
|Full charge below 70% of positive design capacity|Medium. Compare observed runtime.|
|Unresponsive window|Informational snapshot.|
|Denied, absent or failed provider|Access Restricted when recognized, otherwise Unavailable. No battery can be Not Applicable. Collected means a query returned data, never proof of overall health.|

Confidence is qualitative. High covers direct critical/high observations and recognized denials. Other rules are moderate. The UI flags possible overlap between low space and update or event findings without assigning cause. The first 120 rule outputs per provider are retained. Protection state is descriptive to accommodate managed endpoints.

