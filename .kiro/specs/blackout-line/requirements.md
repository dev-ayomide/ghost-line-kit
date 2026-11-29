# Requirements Document

## Introduction

Blackout Line is a disaster-mode line in `/apps/blackout-line`. It works on any phone over SMS and USSD. A person can text a US ZIP code to get the active official weather alerts for that place, ask for the nearest shelter, and tell a saved family list "I'm OK" or "I need help". It also has a simulate-storm mode for demos. Alerts come from the US National Weather Service (NWS) API at `api.weather.gov`.

Decisions already made, and binding on this spec:

1. **Public API only.** The app imports only from `@ghostline/kit` and relative files inside `apps/blackout-line`. It never imports `kit/src/...`. The import-check hook does not exist yet, so a test covers this (optional, as in the Oja Ghost spec).
2. **Drop-in for the Phantom Handset.** `createBlackoutLine(deps)` returns an object shaped like `HandsetApp` in `phantom-handset/server/apps.ts` (`id`, `name`, `tools`, `intentNames`, `copy`, `buildToolCall`, `eraseUserData`, `llm`, `nextStep`). `HandsetApp` itself is not imported from `phantom-handset`. Rendering is plain text, so `renderOutput` is omitted.
3. **Injected dependencies.** `deps` carries `store: Store`, `clock: Clock`, `sms: ChannelAdapter` (for family messages), `fetchAlerts` (a function), `locateZip` (a function), `demo` and a logger. Defaults are `MemoryStore` and `SystemClock`. Nothing is read from `process.env`.
4. **No network in tests.** The NWS call is an injected function. Tests, the Phantom Handset and demo mode never call the network. Demo mode uses a stored fixture in the NWS response shape.
5. **Generic User-Agent.** The NWS `User-Agent` is a generic app name from the App_Config. It contains no personal email, name or phone number.
6. **Emergency copy rules** from `feature-phone-ux.md`: action first, then source; no jokes, no spooky wording, no emoji; every reply tells people to follow official instructions. Halloween flavour never appears in a reply.
7. **Codes.** USSD `*385#` and SMS short code `38500`, as in `phantom-handset/src/config/handset-config.ts`. The handset opens USSD with `MENU` and starts an SMS chat with `ALERTS`.
8. **Respond only, never push.** The app replies to a person who wrote to it. It sends no unprompted alert to anyone. The only messages to other people are family invitations and check-ins (Requirements 6 and 7).
9. **STOP and DELETE are respected** (Requirement 9).

Facts about the current kit that shape these requirements:

- `MessageProcessor` handles `STOP`, `DELETE`, `START` and `MORE` before the app sees a message. It does not handle `HELP`. Its default copy tells people to "Send HELP for options". In this app `HELP` means "I need help" (Requirement 7), so every kit text that names `HELP` must be replaced with `MENU` through `copy` and `nextStep` (Requirement 10.8, D3).
- `isSubscribed(store, phone)` is exported by the kit. It is `false` for a number that never wrote to the service, so the app can tell which family members have written in and not stopped.
- The kit has no scheduler and no list or scan operation on `Store`. The app keeps its own index keys, and `eraseUserData` deletes by those keys.
- The kit rate limiter has an `outbound` direction that the app can use per recipient.
- `Tool.inputSchema` is a `z.ZodType` and the kit does not export `zod`. `zod` is approved for this app (D2).
- NWS does not look up ZIP codes. Its active-alerts endpoint takes a point (`?point=lat,lon`), a state or a zone. The app therefore needs a ZIP-to-point lookup. D4 picks a small demo table of verified ZIPs behind an injectable `locateZip`.
- Replies use the plain letter set GSM-7, so a reply that carries any other character drops from 160 to 70 characters per SMS.

The alert summariser, the shelter finder, the ZIP and phone validators, the command parser and the check-in planner are pure functions. The two properties you named are verified with fast-check. These tests are required. Other tests are optional unless marked required.

## Glossary

- **Blackout_Line**: the app in `/apps/blackout-line`.
- **Person**: anyone who writes to the line, identified by phone number.
- **ZIP**: a 5-digit US ZIP code. A ZIP+4 is accepted and cut to 5 digits.
- **Alert**: one active NWS alert for a place, from `api.weather.gov` (a GeoJSON feature with `properties`).
- **Action_Text**: what the Person should do, taken from the alert's `instruction` field. It is cleaned to GSM-7 (Requirement 2.4). If the alert has no instruction, it is a fixed generic line from the App_Config that says NWS gave no instruction (Requirement 2.3).
- **Source_Line**: the sentence that names where the information comes from. Live: `Source: US National Weather Service.` Demo data and simulation have their own honest source lines (Requirements 3.4 and 8.2).
- **Official_Line**: a fixed short sentence from the App_Config: `Follow official instructions.` (wording in config).
- **Alert_Summary**: the SMS or USSD text for one Alert: Action_Text, then Source_Line, then context (event, area, end time).
- **Budget**: the number of characters an Alert_Summary may use. It comes from `LIMITS` (Requirement 2.7).
- **Shelter**: one entry of the Demo_Shelter_List.
- **Demo_Shelter_List**: a small, clearly labelled, fictional dataset of shelters with a location. It is not real and the app says so (Requirement 5).
- **Family_List**: the Person's saved list of up to 5 Family_Members.
- **Family_Member**: a phone number with a label on a Person's Family_List, with a status: `pending`, `confirmed`, `declined` or `removed`.
- **Invitation**: the one SMS sent to a new Family_Member to ask for consent (Requirement 6).
- **Check_In**: one `OK` or `HELP` from a Person, delivered to the Person's Eligible_Members.
- **Eligible_Member**: a Family_Member who is `confirmed`, appears once after normalising the number, and for whom `isSubscribed` is `true`.
- **Simulation**: a per-Person mode that serves a fixture storm, marked in every reply (Requirement 8).
- **Demo_Mode**: `deps.demo === true`. The app uses the stored fixture and never calls `fetchAlerts`.
- **App_Config**: `apps/blackout-line/src/app.config.ts`: name, codes, menus, limits, copy, fixture names and the User-Agent string.

## Requirements

### Requirement 1: Public API Boundary and Drop-in Shape

**User Story:** As a developer, I want the app built only on the kit's public API and ready to replace the stand-in, so that it proves the skeleton.

#### Acceptance Criteria

1. THE Blackout_Line source SHALL import only from `@ghostline/kit`, relative files inside `apps/blackout-line`, and `zod` (D2). It SHALL NOT import `kit/src/...` paths.
2. THE Blackout_Line SHALL NOT call a model SDK, an `@aws-sdk/*` package, a telco SDK or `fetch` directly. Model, store and channel access go through kit interfaces, and the NWS call goes through the injected `fetchAlerts`.
3. THE Blackout_Line SHALL export `createBlackoutLine(deps?)` that returns an object with `id` (`'blackout-line'`), `name` (`'Blackout Line'`), `tools`, `intentNames`, `copy`, `buildToolCall`, `eraseUserData`, `llm` and `nextStep`, with types compatible with `HandsetApp`.
4. THE factory SHALL default `store` to `MemoryStore` and `clock` to `SystemClock`. WHEN `sms` is missing, THE check-in and invitation tools SHALL reply that family messages are unavailable and SHALL send nothing.
5. THE `fetchAlerts` dependency SHALL have the type `(point: { lat: number; lon: number }, opts: { userAgent: string; timeoutMs: number }) => Promise<unknown>`. The injected function owns the timeout (the app has no timer or `AbortSignal` types, C2). A production wiring that calls `api.weather.gov` is outside this spec (D6).
6. THE Blackout_Line SHALL keep every user-visible string, number, limit, intent name, code, fixture name and the User-Agent in the App_Config.
7. THE App_Config SHALL set the USSD code to `*385#` and the short code to `38500`, and SHALL accept `MENU` as the USSD opening text and `ALERTS` as the first SMS.
8. THE Blackout_Line SHALL add no dependency except `zod` (approved, D2), used only for tool input schemas and the NWS response shape. It SHALL NOT add another without approval.
9. THE Blackout_Line SHALL read no environment variable and hold no secret.

### Requirement 2: Official Alerts by ZIP, Action First

**User Story:** As a person in a storm, I want to text my ZIP and learn what to do and who says so.

#### Acceptance Criteria

1. WHEN a Person sends a 5-digit ZIP (alone, or as `ALERTS 77002`), THE Blackout_Line SHALL look up the ZIP's point with `locateZip`, call `fetchAlerts` for that point, and reply with the active Alerts, most severe first.
2. THE Blackout_Line SHALL keep only Alerts whose `status` is `Actual`, whose `messageType` is not `Cancel`, and whose `expires` (or `ends`) is later than `clock.now()`. An Alert with neither `expires` nor `ends` SHALL be kept, because hiding a possible danger is worse than showing it (C7). It SHALL drop `Test` and `Exercise` Alerts.
3. THE Alert_Summary SHALL begin with the Action_Text. IF the Alert has no usable `instruction`, THEN THE Action_Text SHALL be the App_Config line `NWS gave no instruction.` followed by one generic safety line chosen by the Alert's severity. The summary SHALL NOT invent a specific instruction.
4. THE Blackout_Line SHALL treat all NWS text as untrusted data. It SHALL remove control characters and links, collapse whitespace, and replace every character that is not in GSM-7 with a GSM-7 equivalent or a space, so that `detectEncoding` returns `GSM-7` for every reply.
5. THE Alert_Summary SHALL contain, in this order: Action_Text, Source_Line, then context in priority order: event name, area, end time. IF the Budget is too small for all of it, THEN THE summariser SHALL drop context from the end of that order first. It SHALL NOT drop the Action_Text or the Source_Line.
6. IF the Action_Text alone does not fit in the Budget after the Source_Line and the Official_Line are placed, THEN THE summariser SHALL cut the Action_Text at a word boundary, end it with `...`, and keep the Source_Line. The first 40 characters of the Action_Text are always kept. The config SHALL refuse a Budget smaller than the minimum that holds those 40 characters, the Source_Line and the Official_Line.
7. THE Budget SHALL be read from `LIMITS`: on USSD `LIMITS.ussd.screenSoftTarget` (140), and on SMS and web at most 2 segments of `LIMITS.sms.gsm7.concatSegment` per Alert. A reply is a page of whole Alert_Summaries (at most 3) that fits within `LIMITS.reply.maxPreferredSegments`, so the kit never truncates it. IF more Alerts remain, THEN THE reply SHALL say how many and tell the Person to send `NEXT`, which shows the next page for the saved ZIP (C1). No summary SHALL be cut across a segment, and the source SHALL never move to a later message.
8. THE summariser SHALL be a pure function `summariseAlert(alert, ctx, budget)` that never throws, for any input including missing fields, empty strings, very long text, control characters, emoji and right-to-left text.
9. EVERY reply that carries an Alert_Summary SHALL end with the Official_Line. This line is placed with the Source_Line and is dropped only after the context, never before the Action_Text or Source_Line.
10. WHEN there is no active Alert for the ZIP, THE Blackout_Line SHALL say so, name the source and the time of the check, say that this is not a guarantee of safety, and include the Official_Line.
11. WHEN the ZIP is not recognised by `locateZip`, THE Blackout_Line SHALL reply a short reply that the ZIP is not covered by this line yet (the demo coverage is limited), asks the Person to check the ZIP is 5 digits, tells them to use local radio or local officials, and includes the Official_Line. It SHALL NOT say there are no alerts.
12. WHEN `fetchAlerts` rejects (including a timeout after the `timeoutMs` the app passes, default 8000), or returns data that does not match the expected shape, THE Blackout_Line SHALL NOT say there are no alerts. It SHALL say that alerts could not be checked, tell the Person to listen to local radio or call local officials, give the retry word, and include the Official_Line.
13. THE Blackout_Line SHALL validate the NWS response with a schema and SHALL ignore unknown fields. A feature that fails validation is skipped and counted. A response where every feature fails is treated as the failure in 12.
14. THE Blackout_Line SHALL cache a successful result per ZIP in the store for the App_Config time (default 2 minutes) to limit calls to NWS. IF a fetch fails and a cached result is at most 15 minutes old (App_Config), THEN THE reply SHALL show it and state its age. Older data SHALL NOT be shown.
15. THE Blackout_Line SHALL save the Person's last ZIP so that `SHELTER` can use it (Requirement 5.2). The ZIP record SHALL be erased by DELETE (Requirement 9).
16. THE default `locateZip` SHALL read a bundled table of verified ZIPs in the App_Config area (D4), each with a point rounded to 2 decimals. Every entry SHALL be checked against a named public source before it is added, and an entry that cannot be verified SHALL NOT be added: a few correct entries are better than many guessed ones, because a wrong point returns alerts for the wrong place. The table SHALL include the demo ZIPs and the shelter-area ZIPs, and the simulation ZIP when it is not one of them. The table SHALL be labelled in code and README as demo coverage, not full US coverage. `locateZip` SHALL be an injected dependency with this table as the default, and the tools SHALL NOT read the table directly.

### Requirement 3: Demo Mode and Fixtures

**User Story:** As a judge, I want to try the line with no network and no SIM, and know the data is not live.

#### Acceptance Criteria

1. WHEN `deps.demo` is `true`, THE Blackout_Line SHALL answer ZIP requests from fixtures in the NWS response shape, and SHALL NOT call `fetchAlerts`. The fixtures are TypeScript functions in `apps/blackout-line/src/feeds.ts` (`demoFeed` and `stormFeed`) that take the clock and return NWS-shaped objects, so their `expires` is always in the future (C8). There is no `src/fixtures/` folder.
2. THE fixtures SHALL cover at least: one demo ZIP with two Alerts (one with an instruction, one without), and one demo ZIP with none. Both ZIPs are in the demo ZIP table. Any other ZIP in the table gets the no-alert reply with the demo label.
3. THE fixtures SHALL be fictional. They SHALL NOT copy a real alert's text for a real place and time.
4. IN Demo_Mode, THE Source_Line SHALL be `Source: DEMO data, not live NWS.` and every reply SHALL start or end with the word `DEMO`, in plain capitals, so a demo is never read as a live alert.
5. THE tests SHALL use a fake `fetchAlerts` that records its calls, so a test can assert that the network function was or was not called. No test SHALL call a real network.
6. THE fetch fixture and the real response schema SHALL be checked against each other by one test, so the fixture cannot drift from the shape the app expects.

### Requirement 4: NWS Request Rules

**User Story:** As a maintainer, I want the app to be a good NWS client and to leak no personal detail.

#### Acceptance Criteria

1. THE App_Config SHALL hold one User-Agent string that is a generic app name and version (for example `BlackoutLine/1.0 (GhostLineKit open source)`). It SHALL NOT contain an email address, a person's name, a phone number or a personal URL.
2. THE app SHALL pass that string to `fetchAlerts` on every call.
3. A test SHALL assert that the configured User-Agent contains no `@`, no digit run of 7 or more digits, and matches the pattern in the App_Config. This test is **required**.
4. THE app SHALL send the NWS endpoint only a point (latitude and longitude rounded to 2 decimals). It SHALL NOT send a phone number, a ZIP or any user identifier.
5. THE app SHALL call `fetchAlerts` at most once per ZIP per cache window (Requirement 2.14).

### Requirement 5: Nearest Shelter (Demo Dataset)

**User Story:** As a person who must leave home, I want the nearest shelter and how to get there.

#### Acceptance Criteria

1. THE Demo_Shelter_List SHALL hold at least 8 fictional Shelters in at least 3 areas (each area anchored to a verified ZIP point from Requirement 2.16, with shelter points a few miles from it), each with an id, name, a street address, a point and a capacity note. Names and addresses SHALL NOT match real places.
2. WHEN a Person sends `SHELTER`, THE Blackout_Line SHALL use the ZIP in the message (`SHELTER 77002`) or, if none, the saved last ZIP. IF neither exists, THEN it SHALL ask for a ZIP.
3. THE Blackout_Line SHALL return the single nearest Shelter by great-circle distance from the ZIP's point, with the name, address and distance in miles, rounded to 1 decimal. IF two Shelters tie, THEN the one with the lower id SHALL win, so the result is stable.
4. THE nearest-shelter function SHALL be pure: `nearestShelter(origin, shelters)` returns the Shelter with the smallest distance, or `undefined` for an empty list.
5. THE shelter reply SHALL start with the action (`Go to <name>, <address>.`), then the label `DEMO shelter list, not real. Do not travel to it.`, then the Official_Line, and SHALL suggest calling 211 or local officials for real shelters. The number is in the App_Config.
6. WHEN the nearest Shelter is farther than the App_Config limit (default 50 miles), THE reply SHALL say no demo shelter is near, with the same label and Official_Line.
7. THE Blackout_Line SHALL NOT present the Demo_Shelter_List as an official source in any channel, and SHALL NOT claim a Shelter is open.
8. THE Demo_Shelter_List SHALL be replaceable by an injected provider without a change to the tools, so a real open dataset can be added later (D6).

### Requirement 6: Family List, Consent and Invitations

**User Story:** As a person, I want my family to get my check-ins, and as a family member, I do not want messages from a stranger who typed my number.

The consent and abuse design below is approved (D1). The numbers are App_Config defaults.

#### Acceptance Criteria

1. WHEN a Person sends `FAMILY ADD <phone> <label>`, THE Blackout_Line SHALL validate the number as E.164 (with `+1` assumed for 10 US digits), reject the Person's own number, reject duplicates after normalising, and require a label of 1 to 20 GSM-7 characters.
2. THE Family_List SHALL hold at most 5 Family_Members (`confirmed`, `pending` or `declined` count). A sixth add SHALL be refused with a short reply.
3. A new Family_Member SHALL start as `pending`. A `pending` member SHALL NOT receive any Check_In.
4. THE Blackout_Line SHALL send exactly one Invitation to the new number. The Invitation SHALL say who asked (the Person's label for themselves, or `Contact ending` and the last 4 digits of their number if none), what Blackout Line is (its name and short code), what the person will receive (their I'm OK and I need help texts), and how to answer: reply YES to agree, reply NO or STOP to block, and that doing nothing sends nothing. The wording is `copy.invitation` in the App_Config and is: `{asker} asked to add this number to a family safety list on Blackout Line ({code}). You would get their I'm OK and I need help texts. Reply YES to agree. Reply NO or STOP to block. If you do nothing, nothing is sent.` It SHALL be GSM-7 and fit in 2 segments.
5. WHEN a number replies `YES`, THE Family_Member SHALL become `confirmed` for every Person who invited that number and has a live Invitation, and each of those Persons SHALL get a short confirmation. WHEN it replies `NO`, THE Family_Member SHALL become `declined` and the number SHALL be added to a block record, so no Person's later Invitation reaches it.
6. AN Invitation SHALL expire after 7 days (App_Config). The member then counts as `declined`, and a new Invitation to the same number from the same Person SHALL NOT be sent for 7 days.
7. THE Blackout_Line SHALL send no Invitation to a number that is blocked, for which the kit's `hasStopped` is `true` (K1: a number that sent STOP, even if it never wrote before), or that already has a live Invitation from the same Person.
8. Per Person, THE Blackout_Line SHALL send at most 5 Invitations per day (App_Config). Per recipient number, it SHALL send at most 2 Invitations per day from all Persons together, checked with the kit rate limiter in the `outbound` direction keyed by the recipient number. When a limit stops an Invitation, the Person is told to try later, and nothing is queued.
9. THE Invitation SHALL contain no alert text, no location and no link.
10. WHEN a Person sends `FAMILY REMOVE <n>`, THE member SHALL be removed at once, receive no later Check_In, and be sent no message. WHEN a Person sends `FAMILY LIST`, THE reply SHALL show each member's label, status and the last 4 digits of the number, never the full number.
11. WHEN a Family_Member sends `STOP` to the line, THE kit marks that number unsubscribed, and the Blackout_Line SHALL NOT send it any further message from any Person, whatever its list status.
12. THE Family_List SHALL be usable only by the Person who owns it. No Person can read, list or reuse another Person's list.
13. THE Blackout_Line SHALL keep a reverse index from a member number to the Persons whose lists hold it, so that a member's DELETE removes that number from every list (Requirement 9.4).
14. THE number validator, label validator and the list operations (add, remove, confirm, decline, expire) SHALL be pure functions over a Family_List value, so property tests can cover them.

### Requirement 7: Check-Ins (OK and HELP)

**User Story:** As a person, I want to tell my family I am safe or that I need help in one word, and have each of them told once.

#### Acceptance Criteria

1. WHEN a Person sends `OK`, THE Blackout_Line SHALL send an "I'm OK" message to every Eligible_Member. WHEN a Person sends `HELP`, THE Blackout_Line SHALL send an "I need help" message to every Eligible_Member. `HELP` SHALL NOT mean "show help" in this app (D3).
2. THE check-in planner SHALL be a pure function `planCheckIn(list, subscribedNumbers)` that returns the recipients: the confirmed, subscribed members, each number exactly once, in list order. Pending, declined, removed, unsubscribed, duplicate and own numbers SHALL NOT appear.
3. EACH Eligible_Member SHALL receive exactly one message for one Check_In. Duplicate entries for the same number, a repeat of the same kind of Check_In from the same Person within 30 seconds (a double press or a webhook retry), and a retry after a failed send SHALL NOT produce a second message to a member who already received one.
4. THE Blackout_Line SHALL store the Person's last Check_In record (kind, time, and one status per recipient: `queued`, `sent` or `failed`), and SHALL treat a Check_In of the same kind within 30 seconds (App_Config) as a repeat of that record, because `ToolContext` carries no message id (C3). It SHALL send to a recipient only while its status is not `sent`. It SHALL write `sent` after the channel returns ok, and SHALL retry a failed send up to 3 times within the same request.
5. IF the process stops between a successful send and the write of `sent`, THEN the member may receive a second message once. The spec accepts this at-least-once limit for a safety message and the requirement text, tests and README SHALL state it. (The `Store` has no atomic update.)
6. THE message to a member SHALL be short, GSM-7, at most 2 segments, and name the sender (label or last 4 digits). For `OK`: `<sender> says: I'm OK. Reply STOP to stop these messages.` For `HELP`: the action first: `Try to call <sender> now. <sender> says: I need help. If it is an emergency call 911. Reply STOP to stop these messages.` The emergency number is in the App_Config.
7. THE message SHALL NOT include the sender's location, ZIP or alert text.
8. THE reply to the Person SHALL say how many people were sent the message and how many were not (pending or failed), and SHALL include the Official_Line. For `HELP` the reply SHALL begin with `If you are in danger call 911.`
9. IF the Family_List has no Eligible_Member, THEN THE reply SHALL say nobody was sent the message, explain `FAMILY ADD`, and for `HELP` still begin with the emergency line.
10. Per Person, THE Blackout_Line SHALL allow at most 3 `OK` Check_Ins per hour and at most 6 `HELP` Check_Ins per hour (App_Config). Per recipient, it SHALL apply the kit `outbound` rate limit. When a limit applies, the Person is told, and the Check_In is NOT queued. A HELP stopped by the recipient limit SHALL still tell the Person to call 911.
11. ON USSD, `OK` and `HELP` SHALL ask for confirmation (`1 Send  2 Cancel`) because a USSD digit is easy to press by mistake. ON SMS and web, the word itself sends.
12. THE Check_In SHALL be sent through the injected `sms` `ChannelAdapter`, and SHALL send to no number outside the Person's Family_List.
13. THE Check_In count and recipients SHALL be logged as message ids and counts only, with masked numbers. No message body or label is logged.
14. THE Check_In sending SHALL NOT happen in Simulation (Requirement 8.4).

### Requirement 8: Simulate-Storm Mode

**User Story:** As a judge or a trainer, I want to see the line at work in a storm without any real alert, and never confuse it with a real one.

#### Acceptance Criteria

1. WHEN a Person sends `SIMULATE` (or chooses it in the menu), THE Blackout_Line SHALL turn Simulation on for that Person, and WHEN the Person sends `SIMULATE OFF` or `EXIT`, it SHALL turn it off. Simulation also ends after 60 minutes (App_Config).
2. WHILE Simulation is on, THE Blackout_Line SHALL answer ZIP and `SHELTER` requests from the storm fixture, never call `fetchAlerts`, and use the Source_Line `Source: SIMULATION, not a real alert.`
3. WHILE Simulation is on, EVERY reply to that Person, including errors, menus, USSD screens and confirmations, SHALL start with `SIMULATION ONLY.` and end with `Not real. Send SIMULATE OFF to end.` On a USSD screen the short form `SIMULATION ONLY` on the first line SHALL be used so the screen stays within 140 characters. The root USSD screen shows `0 Exit` in place of Back, and inside a flow `0` keeps meaning Back (C4).
4. WHILE Simulation is on, `OK` and `HELP` SHALL send nothing to any Family_Member. The reply SHALL show who would have been sent the message (labels only) and say that nothing was sent.
5. THE storm fixture SHALL use fictional alert text that names no real agency's real current event, and SHALL still follow the emergency copy rules (action first, no jokes, no emoji). The simulation is signalled by the marker, not by theme.
6. THE `SIMULATE` command SHALL itself carry the marker in its reply, and the reply that ends Simulation SHALL say `Simulation ended. These were not real alerts.`
7. THE marker SHALL be added by one function that wraps every reply, so no tool can forget it. A test SHALL drive every intent with Simulation on and assert the marker in each reply. This test is **required**.
8. A Person's Simulation flag SHALL be erased by DELETE and SHALL NOT survive a restart of the demo into another Person's session.

### Requirement 9: Privacy, STOP, DELETE and Logging

**User Story:** As a person, I want my number, my ZIP and my family list kept private and erased when I ask.

#### Acceptance Criteria

1. THE Blackout_Line SHALL mask phone numbers with `maskPhoneNumber` in every log line, trace summary and error. It SHALL NOT print a full number, including a family member's number.
2. THE Blackout_Line SHALL NOT log message bodies, alert text, labels or ZIPs. It SHALL log message ids, lengths and counts only, using the kit logger.
3. `eraseUserData(phone)` SHALL delete the Person's Family_List, last ZIP, Simulation flag, Check_In records, Invitation records, rate counters the app owns, and cached data that holds the number, and SHALL be safe to call again.
4. WHEN a number that is a Family_Member sends `DELETE`, THE Blackout_Line SHALL use the reverse index (Requirement 6.13) to remove that number from every Person's list and delete its Invitation and block records that name it. It SHALL then leave no copy of the number except in the kit's own rate state for the current window.
5. WHEN a Person sends `STOP`, THE Blackout_Line SHALL send that Person nothing further, and SHALL send no Check_In or Invitation for that Person, until the Person sends `START`. The Family_List is kept.
6. THE Blackout_Line SHALL store phone numbers of Family_Members only in the owner's list, the reverse index and the check-in records, and SHALL store them only in the normalised E.164 form.
7. THE ZIP saved for `SHELTER` SHALL be the only location data stored for a Person, and SHALL be 5 digits.
8. THE Blackout_Line SHALL validate every tool input with a schema and treat message text as untrusted data. It SHALL build no code, query or store key from text. Store keys use the kit-provided phone, a normalised number or a config id.
9. User-facing errors SHALL be short, tell the Person what to do next and include the Official_Line when they concern an alert or a check-in. They SHALL NOT contain a stack trace or an internal id.
10. THE Blackout_Line SHALL add no webhook. Webhook authentication stays in the kit and the host.

### Requirement 10: Feature-Phone UX, USSD Menu and Reply Limits

**User Story:** As a person on a $10 phone in an outage, I want short screens and clear next steps.

#### Acceptance Criteria

1. THE Blackout_Line SHALL read every channel limit from `LIMITS` and SHALL define no copy of an SMS or USSD limit.
2. WHEN a Person dials `*385#` or sends `MENU`, THE Blackout_Line SHALL show a menu of at most 5 options plus `0 Back` and `00 Menu`: `1 Alerts  2 Shelter  3 I'm OK  4 I need help  5 Family`. `SIMULATE` is available by SMS and web and is listed in the `MENU` text reply, not as a sixth USSD option.
3. THE USSD screens SHALL be 140 characters or fewer and SHALL never exceed `LIMITS.ussd.screenHardCap`. Menus SHALL be rendered with the kit menu functions.
4. THE Blackout_Line SHALL keep multi-step USSD flow state (for example choose Alerts, then type the ZIP) under an app-owned store key, and SHALL resume it within the session timeout. A timed-out session SHALL start from the menu and SHALL NOT send a Check_In or an Invitation.
5. ON USSD, an Alert_Summary SHALL fit one screen with the Action_Text, the Source_Line and the Official_Line (Requirement 2.5 and 2.6), and SHALL name the SMS command for the full text (`Full text: SMS your ZIP.`) when that fits. The hint SHALL be dropped when it would push the summary below the minimum budget, and always in Simulation (C6).
6. EVERY SMS reply SHALL be at most 3 segments, with `Reply MORE` when there is more.
7. THE Blackout_Line SHALL rely on the kit formatting functions for splitting and SHALL NOT split text itself. It SHALL NOT split a number, a ZIP, a phone number or a word across segments or screens.
8. THE Blackout_Line SHALL replace every kit text that names `HELP` (`resubscribed`, `unrecognized`, `nothingMore`, and the default next step) through `copy` and `nextStep` with `MENU`. THE `nextStep` SHALL be at most `LIMITS.reply.nextStepMaxLength` characters. The kit-owned error texts that name `HELP` SHALL be replaced through the kit's optional `errorCopy` (K2).
9. THE Blackout_Line SHALL NOT send a link as the only way to do something, SHALL NOT use emoji, jokes or Halloween wording in any reply, and SHALL write every reply in GSM-7 so `detectEncoding` returns `GSM-7`.
10. THE Blackout_Line SHALL tell every Person in the `MENU` and first-use reply that it is not a replacement for emergency services and to call 911 in an emergency, and SHALL include the Official_Line.
11. WHEN a message is not understood, THE Blackout_Line SHALL reply with the `unrecognized` copy and up to 3 example commands (`77002`, `SHELTER`, `OK`).
12. THE Blackout_Line SHALL support English only in this spec. Other languages SHALL be addable by App_Config entries only.

### Requirement 11: Property-Based Tests

**User Story:** As a maintainer, I want the two safety promises proven by properties, not only by examples.

#### Acceptance Criteria

1. THE project SHALL include a property-based test, **required**, that for any generated Alert (including missing, empty, very long, control-character, emoji, right-to-left and non-GSM fields, and a missing instruction) and any Budget at or above the minimum, `summariseAlert` returns text that: begins with the Action_Text (or, when it does not fit, with its cut form from Requirement 2.6, which keeps at least the first 40 characters); contains the Source_Line; contains the Official_Line; is at most the Budget; and is GSM-7. WHEN the cleaned instruction fits, the output SHALL contain it in full.
2. THE project SHALL include a property-based test, **required**, that for any generated Family_List (with duplicates, differently written copies of one number, pending, declined, removed and unsubscribed members, and the sender's own number), executing a Check_In with a fake `ChannelAdapter` sends to each Eligible_Member exactly once, and to no one else. The test SHALL repeat the same Check_In within the 30-second window and assert no second send, and SHALL make the fake fail some sends and assert that each member still has exactly one successful send.
3. THE project SHALL include a test, **required**, for the User-Agent (Requirement 4.3), and a test, **required**, for the Simulation marker (Requirement 8.7).
4. THE project MAY include optional property tests for: `nearestShelter` returns a Shelter whose distance is less than or equal to every other; family-list operations never exceed 5 members and never hold a duplicate number; the ZIP and phone validators never accept a string that normalises to something different from what they return; every reply template of the App_Config is GSM-7 and fits its channel limit; USSD screens are at most 140 characters.
5. THE generators SHALL include alert text with newlines, tabs, URLs, curly quotes, accents and emoji, and phone numbers written in several forms.
6. WHEN a property test finds a counterexample, THE test file SHALL keep it as a named regression example with a comment that says what bug it found.
7. THE property tests SHALL run under `pnpm test` and `pnpm test:pbt`.
8. THE tests SHALL NOT call the network. A test SHALL assert that the fake `fetchAlerts` is not called in Demo_Mode or Simulation.
9. THE project MAY include a scripted walkthrough (ZIP, SHELTER, FAMILY ADD, YES from the member, OK, SIMULATE) and a `HandsetApp` shape check. These are **optional**.

## Decisions (owner, approved)

These answer the questions raised in the first draft. Requirements that depend on them are marked "(D1)" to "(D6)".

- **D1. Family consent and abuse design: approved as proposed.**
  - Opt-in by reply: a number is `pending` until it replies `YES` to one Invitation. Nothing else goes to a `pending` number (Requirements 6.3 to 6.5).
  - Exit: `NO` blocks the number globally, for every Person. `STOP` stops everything (kit). A Person can remove a member. A member's `DELETE` removes the number from all lists and removes the block record (Requirements 6.5, 6.10, 6.11 and 9.4).
  - Numbers: 5 family members per Person, 5 Invitations per Person per day, 2 Invitations per recipient per day from all Persons, 7-day expiry and 7-day no-repeat, 3 `OK` and 6 `HELP` Check_Ins per Person per hour (Requirements 6.2, 6.6, 6.8 and 7.10).
  - The Invitation names the asker by the Person's label, with the last 4 digits of the number as the fallback (Requirement 6.4).
  - After a member's `DELETE`, the block record is erased, so the same number can be invited again after the 7-day no-repeat period.
  - A Check_In is **not** a broadcast under `security.md`: the Person sends it, it goes to at most 5 people who opted in, and nothing is pushed on a timer. It needs no human approval gate. A proactive alert push to many people would be a broadcast, and it belongs to Night Shift with its approval gate.
- **D2. `zod` is approved for `apps/blackout-line`**, for tool input schemas and the NWS response shape only. It is recorded in `.kiro/steering/tech.md`. No other dependency is added.
- **D3. `HELP` means "I need help".** It sends in one step on SMS and web, and asks `1 Send  2 Cancel` on USSD. Every kit text that names `HELP` is replaced with `MENU` (Requirement 10.8).
- **D4. ZIP data: a small demo table of verified ZIPs** (owner, updated: fewer correct entries over about 100 guessed ones) behind `locateZip`, used in tests and Demo_Mode. `locateZip` stays injectable, so a full table can be added later without a change to the tools (Requirement 2.16).
- **D5. Simulation marker.** In Simulation only, the marker comes before the action (Requirement 8.3).
- **D6. Out of this spec.** (a) A production `fetchAlerts` that calls `api.weather.gov`. (b) Swapping the stand-in in `phantom-handset/server/apps.ts` for `createBlackoutLine`, and giving it `sms`. (c) How the handset shows messages sent to family numbers and lets a demo member reply `YES` from another number. (d) A real open shelter dataset. (e) The NWS User-Agent stays a generic app name with no contact details. The owner accepts that NWS then has no contact for the project.
- **D7. Design decisions approved.** K1 (kit: `hasStopped`, and STOP from a number with no record writes `{ subscribed: false }`) and K2 (kit: optional `errorCopy` on `MessageProcessorConfig`) are approved and recorded in `.kiro/steering/tech.md`. Each needs a kit test and must not change behaviour for existing apps, including Oja Ghost. Requirement changes C1 to C8 are approved and applied in this file (Requirements 1.5, 2.2, 2.7, 2.12, 3.1, 6.7, 7.3, 7.4, 8.3, 10.5 and 11.2).
