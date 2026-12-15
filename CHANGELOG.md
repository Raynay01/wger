# Changelog for the next release

> [!IMPORTANT]
> This release comes with some breaking changes for self-hoster. Please read carefully.

## New features

### Double progression
Progression requirements can now reference the top of the prescribed range via the new rules `max_repetitions` and `max_weight`, and the new `all_sets` flag requires every prescribed set to qualify. Together they enable classic double progression schemes ("work from 8 to 12 reps at a fixed weight, add weight only once all sets reach 12"), e.g. `{"rules": ["max_repetitions"], "all_sets": true}`.

### Professionals, patients and multidisciplinary follow-up (RP Performance)
Trainers, physiotherapists and nutritionists work in organizations
(`/api/v2/organization/`, `/api/v2/membership/`) and register their council
number (`/api/v2/professional-registration/`, CREF, CREFITO or CRN; the number
and state are optional in training and nutrition, a CREFITO number is required). They invite
patients per discipline (`/api/v2/care-relationship/`); the patient accepts with
an explicit consent, which is recorded (`/api/v2/consent/`).

* The app shows the modules of the patient's professionals only
  (`/api/v2/care/modules/`), and `/api/v2/care/my-day/` returns the training,
  meals, logged totals, water and physio exercises of a calendar day.
* Nutrition plans, routines and the new physio protocols can be written by a
  professional for a patient (`care_relationship` on create). They start as a
  draft the patient does not see; `publish` freezes the version, `new-version`
  creates an editable copy and the previous version stays readable as
  superseded. Only the author edits a prescription, so a nutritionist cannot
  change a routine and vice versa. Plans and routines without author behave as
  before.
* Patients share read-only summaries with each professional
  (`/api/v2/access-grant/`, read via `care-relationship/{id}/shared/`), every
  read is logged. Reads of what the patient records in the professional's own
  module (food diary, training logs, planned versus done, pain and exercise
  records) are logged too, once per patient, kind of data and day; both are
  part of the patient's data export. Professionals leave notes for each other
  (`/api/v2/multidisciplinary-note/`).
* Nutrition: meal and meal item `instructions`, substitution options approved by
  the nutritionist (`/api/v2/substitution-option/`), meal adherence per day
  (`/api/v2/meal-adherence/`), water logs (`/api/v2/water-log/`) and a
  `goal_water_ml` per plan.
* Training: `tempo`, target `rpe` and `range_of_motion` on slot entries (also in
  the routine `structure`), `rpe` on workout logs.
* Invitation links: `care-relationship/{id}/accept/` with the invitation
  `token` works for any email address of the patient.
* Invitation emails: creating an invitation sends nothing; the professional
  sends it with `care-relationship/{id}/send-email/` (at most every ten
  minutes, `invitation_sent_at` tells when). The link points to `WEB_APP_URL`,
  the app is named after `WEB_APP_NAME`.
* Google login: set `GOOGLE_CLIENT_ID` (and `GOOGLE_CLIENT_SECRET`) to enable
  it; web clients send Google's ID token to the headless provider token
  endpoint.
* New web app in `rp-web/` (Next.js) for patients and professionals, see its
  README.
* Data subject rights (LGPD): `/api/v2/care/my-data/` exports all personal
  data of the user as JSON, including who read what they shared.
  `/api/v2/data-request/` records a deletion request, which ends the
  follow-ups at once; the platform admin deletes the account in the Django
  admin, which refuses while professionals hold clinical records about the
  person. Requests stay as evidence after the deletion.
* The set descriptions ("3 Sets", "RiR", "rest") are translatable again.
* `import-exercise-names-pt` adds Brazilian Portuguese names to the 804
  exercises of the public library without a Portuguese translation, from a
  file in the repository keyed by exercise UUID. They are Portuguese
  translations marked by their author, without a description; running it
  again updates them, and a Portuguese translation from the wger.de sync
  replaces them instead of failing on the one-translation-per-language rule.
* `import-taco-products` imports the TACO (Tabela Brasileira de Composição de
  Alimentos, NEPA/UNICAMP): 590 Brazilian foods in Portuguese, with category,
  fiber and sodium, rounded as printed. The pinned CSV is verified by checksum,
  a second run updates instead of duplicating. Foods the table gives no values
  for are skipped, not guessed. It also adds about 700 household measures
  (colher de sopa, concha, xícara, ...) with the grams of the POF/IBGE table,
  through a hand-curated TACO to POF mapping kept in the repository; measures
  that whole grams would change by more than 5% are left out.
* `/api/v2/care/my-day/` gives the household measure and the grams of each
  prescribed meal item.
* Agenda: professionals schedule consultations, sessions and assessments
  (`/api/v2/appointment/`), both sides can cancel. `/api/v2/care/calendar/`
  gives the patient's days (training or rest, food plan, physio protocols,
  appointments) in the patient's timezone. Prescriptions created without a
  start date start on the patient's calendar day instead of the server's.
* `/api/v2/care/activity/` gives each open follow-up of the professional the
  last day the patient recorded something in that area (training sessions and
  sets; food diary, meal adherence and water; physio exercises and pain), in
  the patient's time zone, and the days since.
* Two-step verification for professionals: with `CARE_PROFESSIONAL_MFA`, an
  account with an active membership in an organization gets `403` with
  `"code": "mfa_required"` from the API until it has an authenticator app or
  a security key, whatever the authentication (session, JWT, API key, OIDC).
  The organization, council registration and `/api/v2/care/mfa/` (status)
  stay open; `/api/v2/care/mfa/qr/` draws the QR code of allauth's setup link.
  The web app has a security page (QR code, recovery codes) and asks for the
  code at login, also after Google's sign-in.
* Email notices outside the app, without health data or message content:
  messages still unread after 5 minutes (at most one email per conversation
  and hour, sent every 5 minutes by Celery or by `manage.py
  send-message-notices` from cron), plans a professional published, and
  appointments scheduled, moved or cancelled (to the other side, with the time
  in the recipient's time zone). `/api/v2/care/notices/` reads and changes the
  user's choices (all on by default); every notice sent is recorded (kind and
  time) and part of the data export.
  The same notices go to the user's phones through Firebase Cloud Messaging
  once it is configured: the app registers its token on
  `/api/v2/care/push-devices/` (a known token moves to the user now logged in)
  and removes it on `push-devices/remove/`; `push_*` fields in
  `/api/v2/care/notices/` turn them off, tokens of uninstalled apps are
  dropped, and each channel is recorded on its own.
* Intake questionnaire (new app `wger.intake`): the person chooses nutrition,
  training and/or physiotherapy and rehabilitation and answers one form, in
  which the questions shared by the services are asked once
  (`/api/v2/intake-form/?services=`). Physiotherapy covers the complaint, its
  history, the pain (body map, 0-10, pattern), the musculoskeletal and health
  history, daily function, goals and attached exams (images and PDFs, virus
  scanned, private storage); training adds the PAR-Q questions. The answers are
  saved while the person goes along (`/api/v2/intake/`), follow-up questions
  depend on earlier answers, and warning signs come back with guidance to see
  a doctor, never a diagnosis. Sending it records the health data consent and
  e-mails the recipients set in the admin (`IntakeRecipient`), who read the
  whole intake and its documents with their verified login
  (`/api/v2/intake-team/`). The plans of the chosen services and their price
  together (`/api/v2/intake-offer/`) come from the admin (`ServicePlan`,
  `ComboDiscount`), provisionally R$ 199 nutrition, R$ 149 training and
  R$ 180 physiotherapy a month, 10 % off for two services and 15 % for three.
  The birthdate goes to the profile; intakes are part of the data export and
  go with the account. The WhatsApp answer must be a number with area code.
  With `CARE_PROFESSIONAL_MFA`, the team reads intakes and their documents only
  with two-step verification turned on (`code: mfa_required` otherwise). In the
  web app, `/comecar` picks the services, `/comecar/anamnese` is the
  step-by-step form (progress bar, autosave, body map with front and back
  views, review before sending), `/comecar/planos` shows the plans with
  WhatsApp links to the team, and `/pro/triagem` lists the intakes received.
  `manage.py intake-team` lists and changes the recipients and the plan
  prices from the server's shell.
* Landing page and plan cards: the home page of the web app presents the
  service with a download button on the first screen (the published Android
  app or the install of the web app, no store links) and the plan cards. The
  cards (nutrition, training, nutrition + training, physiotherapy) come from
  the public `/api/v2/intake-options/` with their prices; title, texts,
  benefits, conditions and on/off are edited in the admin (`PlanOption`) or
  with `manage.py intake-team option`. `/comecar` starts with the chosen card
  and its details before the anamnesis of its services.
* Branded products, ready meals and barcodes in the food search: the food
  pickers search Open Food Facts (Brazil) on request
  (`/api/v2/ingredient-off-search/?q=`, 10 searches per minute, cached for a
  day) and read the barcode with the phone camera or typed in. The chosen
  product is brought into the catalog through `/api/v2/ingredient/?code=`.
* Free demonstrations of the exercises: the installer downloads the photos
  and videos of wger.de (Creative Commons, shown with their author) and the
  library, the routine and the patient's day show them when the team has no
  video of its own. `manage.py import-free-exercise-db` adds the exercises of
  free-exercise-db (public domain) that the library does not have, without
  their photos, whose license is unclear.
* Physiotherapy, stretching and mobility in the exercise library: the 123
  stretching and mobility exercises of free-exercise-db get Portuguese names,
  and `/pro/exercicios` groups the library into stretching, mobility,
  myofascial release and activation/stability. Searching "fisioterapia" lists
  all of them.
* Adding an exercise to a student from the library: the exercise page at
  `/pro/exercicios/<id>` has "Adicionar ao treino de um aluno" (student,
  weekday, sets, repetitions, rest, load, % of 1RM, RPE, RIR, tempo). It uses
  the student's draft routine or a new version of the published one; without
  any, it creates a weekly routine starting on Monday with one day per weekday
  (rest by default). The change is published to the student unless unticked.
* Teams add the exercises the library is missing (`/api/v2/exercise-team-new/`:
  Portuguese name, body region and steps, refused when the name already
  exists) and record their video right after. Search results in the library
  and in the exercise pickers show a small moving picture of each exercise:
  its video in a loop, or its start and end photos in turn.
* Exercise library with the team's own demonstration videos: professionals
  record a video per exercise from the phone's camera at `/pro/exercicios`
  (`/api/v2/exercise-team-video/`, up to 100 MB, antivirus checked, private
  file served with range requests). The video shows in the patient's day for
  training and physiotherapy exercises, to the patients of the organization
  only. nginx accepts uploads up to 110 MB.
* Invitations by WhatsApp: `invited_email` of `/api/v2/care-relationship/` is
  optional, an invitation without it is accepted only with the token of its
  link. On the site, "Mandar pelo WhatsApp" creates the invitation and opens
  WhatsApp with the link in one step.
* Payment of the plans through Mercado Pago Checkout Pro (Pix and card), off
  until `MERCADOPAGO_ACCESS_TOKEN` and `MERCADOPAGO_WEBHOOK_SECRET` are set.
  `POST /api/v2/payment/` starts a checkout at the server's price of the
  services and answers the address of Mercado Pago's page;
  `GET /api/v2/payment/` lists the person's payments and
  `POST /api/v2/payment/{id}/check/` reads the status back on the return.
  Mercado Pago's notices go to `/api/v2/payment-notice/`: only signed ones are
  accepted, the status is read from Mercado Pago and the amount must match.
  The team gets an e-mail for an approved payment. With warning signs in the
  intake of the service, the team talks to the person before any payment.
  `/api/v2/intake-offer/` tells whether payments are on (`payments`). Card
  data never reach the server.
* The ALMOVA mobile app logs in with the account of the web app, also for
  accounts created with Google that have no password: the app opens
  `/user/app-auth/` of the web app, which after the login there asks the user to
  confirm and hands the app a login of its own from
  `POST /api/v2/care/app-handoff/` (headless JWT only, 10 per hour per user).
  The app's session counts from the web login, so a professional still logs in
  again after `CARE_PROFESSIONAL_LOGIN_DAYS`; the server's own `/user/app-auth/`
  page carries the login time over the same way.
* Chat between the patient and each professional (`/api/v2/care-message/`),
  with photos and videos (e.g. of an exercise). Messages can be sent while the
  follow-up is active or paused, both sides keep the history. Attachments are
  stored in `PRIVATE_MEDIA_ROOT`, outside the public media folder, and only
  served by `care-message/{id}/attachment/` (with range requests for videos) to
  the two people of the follow-up. `care-message/unread/` counts unread
  messages per follow-up, `care-message/read/` marks them as read. The data
  export contains the patient's messages.
  A patient's video to the trainer can name the exercise it shows
  (`exercise`, `exercise_name`). `care-message/videos/` is the professional's
  queue of the videos their patients sent (`reviewed=true` for the reviewed
  ones), `care-message/{id}/review/` marks one as reviewed (`reviewed_at`) and
  sends an optional `feedback` as a message in the same conversation.
* Periodization: trainers plan macrocycles (`/api/v2/training-plan/`, with a
  goal and a start date) made of blocks (`/api/v2/training-block/`): focus
  (adaptation, hypertrophy, strength, power, endurance, deload, peak,
  transition), length in weeks, optionally the routine of the block, target
  intensity and volume. The blocks follow each other from the start date; the
  API returns the dates of each block and the current published version of its
  routine. Training plans are prescriptions like routines (draft, publish, new
  version). `/api/v2/care/calendar/` gives each day's block and week (`phase`).
  `/api/v2/training-plan/{id}/progress/` compares planned and done per block
  and per week: sessions, sets and load (repetitions times kg, pounds
  converted). Planned comes from the block's routine as prescribed, done from
  all training logs of the patient in that week, by their own time zone.
  Blocks take target sets per week per muscle (`weekly_sets`,
  `[{"muscle": id, "sets": n}]`); the progress returns the planned and done
  sets of those muscles per week and per block, each set counting for every
  primary muscle of its exercise.
* Consistency: `/api/v2/care/consistency/` gives the patient's records per day
  and per week (Monday to Sunday) for up to 26 weeks: training done, missed or
  rest, food recorded, water goal reached, physio exercise done, and the streak
  of days with a record. Only records count, never amounts; prescribed rest
  days and the current day do not break the streak.
* Achievements: `/api/v2/care/gamification/` says whether the patient gets
  achievements and streaks and why not: turned off by the patient
  (`trophies_enabled`), by a professional of an open follow-up
  (`care-relationship/{id}/gamification/`, `gamification_enabled` on the
  relationship), or suspended for 14 days after pain at the alert threshold of
  a physio protocol. Trophies are not evaluated meanwhile. The workout streak of
  the trophies no longer breaks on rest days of the user's routine.
* Nutritional assessment: nutritionists record the anamnesis
  (`/api/v2/nutritional-anamnesis/`: goal, history, medications, allergies,
  preferences, habits) and anthropometric assessments
  (`/api/v2/nutritional-assessment/`: weight, height, waist, hip, body fat).
  The API returns BMI, waist-hip ratio, lean mass, the basal metabolic rate
  (Mifflin-St Jeor, revised Harris-Benedict or Katch-McArdle), the total
  expenditure with the activity factor and the daily target with the goal's
  adjustment. The patient reads them; the records are exported and, like the
  functional assessments, block the account deletion until clarified.
  An assessment can compute the body fat from skinfolds (`skinfold_protocol`
  Jackson-Pollock 3 or 7 sites or Durnin-Womersley, `skinfolds` in mm, Siri's
  equation) and split the target into macronutrients (`protein_per_kg`,
  `fat_percent`; carbohydrates take the rest, returned in `macros`).
  The sharing scope `body.measurements` now also gives the professionals of
  other disciplines the measurements of the last nutritional assessments
  (`anthropometry`: weight, height, BMI, waist, hip, body fat, lean mass),
  without the nutritionist's notes, energy target or macros.
* Nutritionists add foods to the shared database or correct an existing one
  (`/api/v2/professional-food/`). The food is public like any other, marked
  as "Cadastro profissional" with the organization as author; a correction
  copies the values and household measures of the original, which stays
  untouched. Only the organization changes its foods, and only while no
  published plan or diary uses them.
* Physiotherapy: protocols with exercises (`/api/v2/physio-protocol/`,
  `/api/v2/protocol-exercise/`), pain records on the 0-10 scale with alerts for
  the physiotherapist (`/api/v2/pain-record/`, `pain-record/alerts/`), exercise
  records and functional assessments (`/api/v2/functional-assessment/`).

### Powerlifting variations
The `import-powerlifting` command adds powerlifting variations missing from
the library (pause, tempo, low and high bar, safety bar, Spoto, touch and go,
feet-up bench, paused, halting and block-pull deadlifts, sumo variations) with
names in Portuguese and English, and `import-free-exercise-db` gives
Portuguese names to the barbell, band and chain variations of free-exercise-db.
The ALMOVA install script runs both on every update.

### Professional subscription
Professionals (active members of an organization) use the professional area
free for `CARE_PROFESSIONAL_TRIAL_DAYS`, then pay a month at a time
(`CARE_PROFESSIONAL_PRICE`, Pix or card at Mercado Pago). `GET
/api/v2/care/subscription/` returns the state (`trial`, `active`, `exempt`,
`expired` or `not_required`), the dates and the price; `POST` starts the
checkout of one month. When the trial or the paid month ended, the API answers
the professional `402` with `code: subscription_required`, except the
subscription, payments, profile, membership and LGPD endpoints; patients and
their data are not affected. A payment during the trial adds the month after
it. The `pro-access` command exempts accounts (owners, partners), ends an
exemption, adds days and lists the accounts.

### Others
* `extras/docker/almova/`: staging and production stack of ALMOVA with every
  image pinned by version and digest (PostgreSQL 18.7, Redis 8.10.3, PowerSync
  1.28.3, ClamAV 1.5.4, nginx 1.30.6), the server and web app images built
  from this repository and a backup image (pg_dump 18.7, age 1.3.2). nginx only
  exposes the web app, `/api/v2/`, `/allauth/`, `/ps/` and the static files.
* The production server image installs exactly the Python versions of
  `uv.lock`, checked against their hashes, instead of resolving the ranges of
  `pyproject.toml`; its base image and Node are pinned by digest (Node from
  the official image instead of a remote setup script, which failed silently
  when unreachable); `sass` is pinned; and the private media folder exists in
  the image, so a fresh volume is writable for the chat attachments.
* Encrypted backups (`extras/backup/`): `backup.sh` streams the database
  dump and the media folders (the private chat attachments included) into
  age, so no plain copy touches the disk and the server only holds the
  public key; `restore.sh` only restores into a new database; and
  `test-restore.sh` backs up, restores and compares every table and file.
* The ALMOVA web app sends a Content Security Policy with a fresh nonce per
  request (scripts and Next's inline styles need it; Google's sign-in is the
  only outside source) and, in production, HSTS for two years. Every page now
  renders per request, so it gets the nonce.
* The ALMOVA web app publishes its privacy policy, terms of use and account
  deletion steps without a login (`/privacidade`, `/termos`, `/excluir-conta`),
  linked from the home and login pages. The company details come from
  `ALMOVA_LEGAL_NAME`, `ALMOVA_LEGAL_DOCUMENT`, `ALMOVA_PRIVACY_EMAIL` and
  `ALMOVA_LEGAL_COURT`; the texts show as a draft until `ALMOVA_LEGAL_APPROVED=1`.
* The ALMOVA web app installs as an app on the phone (PWA): web manifest,
  icons for Android and the iPhone, and a hint in the patient area (Android's
  install dialog, or the steps of Safari's share menu). A service worker shows
  a page of its own without a connection; it keeps only that page on the
  device, never pages with health data. The web app image now ships `public/`.
* The ALMOVA web app has a public "Baixar o app" page (`/baixar`): on Android it
  offers the app's APK published on the server, with the steps to install it
  outside the Play Store; on the iPhone, the steps to install the site from
  Safari. `extras/docker/almova/publicar-apk.sh` publishes or replaces the APK
  (download or local file, checked to be an APK and against an optional
  sha256), which the site serves from `download/` without a restart.
* Brazilian Portuguese (`pt-BR`) catalog with the trophy names and
  descriptions; every other string falls back to Portuguese (`pt`).
* `/api/v2/measurement/` accepts a `metric_type` instead of a `category` id when
  writing, and can be filtered by `metric_type` and `external_id`. Integrations
  such as scale apps no longer have to look up their category first or keep
  track of the ids of the entries they wrote.
* Exercise contributions always have an author: if none is given, the username
  is used. Everyone who edits an exercise or translation is credited as an
  author, images and videos keep the author of the file.
* The routine date sequences (`date-sequence-gym`, `date-sequence-display`) have
  a new `text_repr_short` per set: repetitions and weight only, without sets,
  RiR and rest, e.g. for notifications.
* Measurements have a new generic `device` source for data written by a wearable
  or sensor app on behalf of the user. Put vendor and model in `extra_data`. It
  is deduplicated on `external_id` and checked against the metric limits like
  every other source.
* Workout logs have an optional `notes` field, so individual sets can get a note
  (e.g. form cues or how the set felt) in addition to the notes of the session.
* Cloudflare Turnstile can be used as captcha on the registration and password
  reset forms, as an alternative to Google reCAPTCHA. The `CAPTCHA_PROVIDER`
  setting selects reCAPTCHA, Turnstile or no captcha, see the settings page in
  the docs.

### Bug fixes
* The barcode lookup (`/api/v2/ingredient/?code=`) answers "not found"
  instead of an error 500 when Open Food Facts can't be reached.
* Photos sent in the chat are encoded again without their metadata (EXIF:
  location, camera, time), turned upright by their orientation first. Before,
  the professional received the GPS location of the patient's photos.
* The PowerSync sync rules for ALMOVA (`extras/powersync/sync_rules.yaml`)
  keep the drafts of prescribed routines and nutrition plans (with their
  meals, items and the foods only they use) off the patient's device. The
  rules of the wger docker repository sync every routine and plan of the
  user, drafts included; the REST API already hid them.

* All 1RM estimates (calculated "1RM" and "1RM total" measurements, personal
  record trophies, routine statistics) now share one calculation. The reps in
  reserve of a set now also raise the estimate of the calculated measurements,
  existing curves change accordingly on their next recalculation. Personal
  records compare sets logged in lb and kg correctly and are no longer awarded
  for sets not counted in repetitions or not weighed in kg or lb. Personal
  record trophies already awarded for such sets are deleted by a migration.
* Counted messages for token expiry, confirmation links, inactive-member reminders,
  and workout-session limits now use locale-aware plural forms.
* Deleting a routine, day, slot, or slot entry now preserves completed workout
  sessions and logs, including performed and target values. Only the references
  to deleted routine structure are cleared. Explicit session deletion and account
  deletion continue to remove the corresponding history. Apply the usual database
  migrations when upgrading; previously deleted history cannot be restored by
  this change.
* Sets with "Until Failure" or "Max Reps" but no repetitions value keep their
  unit in the routine API and show it in the set text.
* The exercise and ingredient syncs no longer hang forever when the remote
  server stops answering. Requests to it now time out, see
  `WGER_REQUEST_TIMEOUT`.
* Gallery and exercise images with more than about 89 megapixels are now
  rejected on upload.

## New settings
*(for self-hoster)*

* `CAPTCHA_PROVIDER` (`none`, `recaptcha` or `turnstile`) replaces `USE_RECAPTCHA`.
  `USE_RECAPTCHA=True` keeps working for now, but `manage.py check` warns about
  it. Turnstile needs `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY`.
* `WGER_REQUEST_TIMEOUT` (default `60`): seconds to wait for an answer from a
  remote server, e.g. `WGER_INSTANCE` during the exercise and ingredient syncs,
  before giving up.
* `DJANGO_PRIVATE_MEDIA_ROOT` (default `/home/wger/private-media`): folder of
  the chat attachments. Keep it on a persistent volume and out of the paths
  nginx serves; it is local storage also when media files go to S3.
* `AWS_DEFAULT_ACL` (default empty): ACL for files uploaded to S3, e.g.
  `public-read` for buckets whose files aren't public by default.
* `CORS_ALLOWED_ORIGINS` (default empty) and `CORS_ALLOW_ALL_ORIGINS`
  (default `False`): origins whose pages may call the API from a browser.
  **Changed default:** production no longer answers cross-origin requests from
  every site. The ALMOVA web app (server-side calls) and the mobile apps
  (native) don't need it; a frontend served from another domain, such as a
  Flutter web build, needs its origin listed here.
* `SECURE_HSTS_SECONDS` (default `0`, off), `SECURE_HSTS_INCLUDE_SUBDOMAINS`
  and `SECURE_HSTS_PRELOAD` (default `False`): HSTS for the pages Django
  serves. Production now runs Django's `SecurityMiddleware` (nosniff,
  referrer and opener policies) and its Content Security Policy middleware:
  the full policy is enforced: scripts only from the site itself or with the
  request's nonce, no inline event handlers, no framing, plugins or foreign
  `<base>`. Media and static hosts on S3 and the hosts of the configured
  captcha (reCAPTCHA or Turnstile) are added to it. The Swagger UI now loads
  its setup script from a separate request, and Redoc no longer loads Google
  Fonts.
* `CARE_PROFESSIONAL_MFA` (default `True` in production): professional
  accounts must turn on two-step verification before using the API.
  `MFA_TOTP_ISSUER` (default `WEB_APP_NAME`) names the account in the
  authenticator app.
* `CARE_PROFESSIONAL_LOGIN_DAYS` (default `30` in production, `0` is off):
  professional accounts log in again this many days after the login, counted
  from the login itself; refreshing the token does not extend it. Patients
  keep the long login (`REFRESH_TOKEN_LIFETIME`).
* `CARE_PROFESSIONAL_SUBSCRIPTION` (default `True` in production),
  `CARE_PROFESSIONAL_PRICE` (default `20.00`, in BRL) and
  `CARE_PROFESSIONAL_TRIAL_DAYS` (default `14`): the monthly subscription of
  the professionals after a free trial. **Existing professionals** start their
  trial at their next request; exempt the owners with
  `python3 manage.py pro-access exempt <email>`.
* `APP_AUTH_SCHEME` (default `wger`, `almova` in production): URL scheme of
  the mobile app that the login through the browser (`/user/app-auth/`) hands
  the token to. **Changed default** in production: the ALMOVA app uses its own
  scheme, so the wger app on the same phone cannot receive the token.
* ALMOVA Docker stack (`extras/docker/almova`): the `https` profile puts
  Caddy in front of nginx with certificates from Let's Encrypt for
  `ALMOVA_DOMAIN`. The access logs of Caddy and nginx no longer keep query
  strings, which can carry tokens. `instalar.sh` installs the stack on a fresh
  Ubuntu server, and `compose.arm64.yml` builds ClamAV for ARM servers, for
  which the official image does not exist.
* `FCM_PROJECT_ID` and `FCM_SERVICE_ACCOUNT_FILE` (default empty, off): push
  notices through Firebase Cloud Messaging (HTTP v1), with the key file of a
  service account mounted as a file.
* `CLAMAV_HOST`, `CLAMAV_PORT` (default `3310`) and `CLAMAV_TIMEOUT` (default
  `30` s): virus scan of uploads (gallery and exercise images, exercise videos,
  chat photos and videos) with a ClamAV daemon. Off while `CLAMAV_HOST` is
  empty, with a warning at start in production; once set, an upload is only
  stored after clamd answers OK, and refused while clamd can't be reached.
* `DJANGO_ALLOWED_HOSTS` (default `*`): host names the installation answers
  to, comma separated. Set it in production, otherwise links in e-mails can be
  made to point to another host; the server warns at start while it is `*`.

## Breaking API changes
*(only relevant if you have your own scripts or interact with the REST API)*

* Progress photos (gallery) are no longer public files. New uploads go to the
  private storage (`DJANGO_PRIVATE_MEDIA_ROOT`) and the `image` field of
  `/api/v2/gallery/` is now the address `/api/v2/gallery/{id}/file/`, which
  serves the file to its owner only and needs the same authentication as the
  rest of the API. The `image` column synced by PowerSync keeps the storage
  path; clients load the file through that endpoint with their token instead
  of building a `/media/` address. Photos from before are served from the
  public media until `python3 manage.py copy-gallery-to-private` copies them
  (it keeps the originals; `--delete-public` removes them once copied).
* Creating exercises via `POST /api/v2/exercise/` now requires the `add_exercise`
  permission. Regular users should use `/api/v2/exercise-submission/`, which
  creates the exercise together with at least one translation.

## Upgrade steps

  ```bash
  docker compose pull 
  docker compose down powersync
  docker compose up -d web
  docker compose up -d powersync
  ```

  Then copy the progress photos to the private storage (the originals stay
  until you add `--delete-public`):

  ```bash
  docker compose exec web python3 manage.py copy-gallery-to-private
  ```
