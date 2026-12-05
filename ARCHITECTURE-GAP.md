# AnyDoor Qatar — Cloud ও Android আর্কিটেকচার যাচাই

৬ ডিসেম্বর ২০২৬। আপনার দেওয়া Cloud SaaS ও Android subgraph-এর সঙ্গে workspace-এর source code মিলিয়ে দেখা হয়েছে। VPS-এ Map view-এর বিল্ড পৌঁছানো আগে যাচাই হয়েছিল। GPS রিলিজ ব্যবহারকারী পুল ও রিবিল্ড করার কথা জানিয়েছেন। VPS Manager সেশনে নির্দিষ্ট GPS রেকর্ড মিলিয়ে দেখা এখনও বাকি।

## Cloud SaaS

| ডায়াগ্রামের অংশ | বর্তমান বাস্তবায়ন | ফাঁক ও পরবর্তী কাজ |
|---|---|---|
| React 19 ও Tailwind Admin Portal | Super Admin, Manager এবং Operator-এর ভূমিকাভিত্তিক পোর্টাল, Map view, প্ল্যান, লাইসেন্স, রুট, শিফট, ডিভাইস ও GPS check-in | গ্রাহক আমন্ত্রণ, অ্যাকাউন্ট পুনরুদ্ধার এবং স্বয়ংক্রিয় বিলিং ভবিষ্যতের কাজ |
| FastAPI, TLS 1.3, cert pinning | FastAPI REST এবং Caddy HTTPS। VPS পরীক্ষা SSH টানেল দিয়ে চলছে। Android WebView ডিভাইসের trust store বা লোকাল স্টেজিং CA ব্যবহার করে | পাবলিক HTTPS, Android trust ও certificate renewal যাচাই বাকি। অ্যাপে certificate pinning নেই। প্রয়োজনে আলাদা pin rotation ও recovery পরিকল্পনা দরকার |
| PostgreSQL 16 | প্রতিষ্ঠান, সদস্য, Paid plan, লাইসেন্স, ডিভাইস, শিফট, রুট, বিরতি, অডিট ও সর্বশেষ GPS check-in। ডিভাইসের Last contact এখানে লেখা হয় | নিয়ন্ত্রিত schema migration ও VPS-এর বাইরের ব্যাকআপ থেকে পুনরুদ্ধার যাচাই বাকি |
| Redis | লগইন সেশন, লগইনের প্রচেষ্টার সীমা ও health check | OTP নেই। Heartbeat timestamp PostgreSQL-এ এবং কার্যকর শিফট WebView/React-এ হিসাব হয়। প্রয়োজন প্রমাণিত হলে Redis-এ মেয়াদযুক্ত cache রাখা যাবে |
| Qatar Maps ও geocoding | OpenStreetMap রাস্তার টাইল, অফলাইন GeoNames Doha/Qatar directory এবং সংরক্ষিত waypoint। FastAPI পুরো পথ স্থানীয় Qatar polygon দিয়ে যাচাই করে | Google বা live geocoding নেই। বাংলা/ইংরেজি UI থেকে আলাদা করে ইংরেজি ও আরবি জায়গার নাম, POI ও দেশ-সীমিত ফলাফল প্রকৃত ডেটা দিয়ে যাচাই করতে হবে। সংরক্ষিত waypoint সরল রেখায় যুক্ত হয় |

## Android ক্লায়েন্ট

| ডায়াগ্রামের অংশ | বর্তমান বাস্তবায়ন | ফাঁক ও পরবর্তী কাজ |
|---|---|---|
| WebView | `OperatorActivity.java` নির্ধারিত HTTPS পোর্টাল খোলে এবং foreground GPS permission অনুমোদনের ফ্লো চালায় | প্রকাশযোগ্য APK, signing ও বাস্তব Android ডিভাইসে পরীক্ষা |
| Map UI | একই React Map view ও WGS-84 route preview। শিফট চালু থাকলে আলাদা simulation marker চলে | একই শিফটে Android ও Chrome-এর marker অবস্থান ও সময়ের তুলনা শেষ করা |
| JavaScript bridge | Portal সরাসরি same-origin HTTPS API ব্যবহার করে। Android host location prompt পরিচালনা করে | বর্তমান প্রবাহে সাধারণ JS bridge দরকার নেই। নেটিভ সুবিধা যুক্ত হলে কেবল সেই নির্দিষ্ট অপারেশনের জন্য API পরিকল্পনা |
| Auth manager ও Keystore | পোর্টালের session cookie, একবার ব্যবহারযোগ্য pairing code এবং scoped device cookie | Android Keystore-এ অ্যাপ-নির্দিষ্ট device key ও secure enrollment protocol এখনও নেই |
| Hardware fingerprint | লাইসেন্সের device limit এবং আলাদা device credential আছে | স্থায়ী hardware identifier সংগ্রহ ছাড়াই Android Keystore key pair দিয়ে অতিরিক্ত device binding যাচাই করার প্রস্তাব |
| Heartbeat ও sync worker | অ্যাপ খোলা থাকলে প্রায় প্রতি ১৫ সেকেন্ডে heartbeat। লাইসেন্স পরীক্ষা করে PostgreSQL-এ Last contact আপডেট হয়। Operator পোর্টাল প্রায় প্রতি ৫ সেকেন্ডে assignment refresh করে | Native background WorkManager ও dedicated device schedule API নেই। প্রথমে foreground Wi-Fi ও Qatar SIM পরীক্ষা। Background দরকার হলে আলাদা lifecycle, retry এবং offline acceptance test |
| Schedule engine | React server time থেকে কাতারের শিফট, রাত পেরোনো সময়, Pause এবং লাইসেন্সের মেয়াদ হিসাব করে। অনুমোদনের তথ্য পুরোনো হলে simulation থামে | Native Java engine নেই। একই সিদ্ধান্ত ওয়েব ও Android-এ রাখতে কার্যকর entitlement ও shift window-এর সার্ভার চুক্তি আগে নির্ধারণ করতে হবে |
| Geocoder ও GeoMath | বাংলা UI-নিরপেক্ষ GeoNames lookup ওয়েবে। মানচিত্রে WGS-84, API-তে boundary যাচাই | Native Geocoder/GeoMath নেই। live lookup যোগ হলে server-side country filter ও polygon নিয়ম পুনর্ব্যবহার করা হবে |

## Subgraph 3 · Location Simulation

| ডায়াগ্রামের অংশ | বর্তমান বাস্তবায়ন | পরিকল্পনা ও পরীক্ষা |
|---|---|---|
| Spoof Service | Android-এ স্বতন্ত্র service নেই। `OperatorPlayback.jsx` ও `RoutePreview.jsx` AnyDoor-এর মানচিত্রে কাল্পনিক অবস্থান চালায় | অ্যাপের নিজস্ব preview session-এ running, paused, complete ও disconnected অবস্থা পরিষ্কার দেখানো। উইন্ডো বন্ধ বা entitlement পুরোনো হলে preview থামে কি না পরীক্ষা |
| Test Providers | Android-wide provider controller নেই। ওয়েব ও স্টেজিং টেস্টে নমুনা অবস্থান ও সময় ব্যবহার হয় | AnyDoor-এর নিজস্ব test harness-এ সীমাবদ্ধ route fixtures। একই fixture দিয়ে Chrome ও Android-এ marker coordinates, সময় ও route completion মিলিয়ে দেখা |
| Joystick Overlay | জয়স্টিক নেই। Manager-এর রুট প্রিভিউতে গতি, Pause ও Reset আছে। Operator-এর assignment playback-এ Pause ও Resume আছে | প্রয়োজন হলে Manager-এর preview-তে অ্যাপের মানচিত্রের ভেতর দিক-নিয়ন্ত্রণ যোগ করা। দিক বদল, Reset এবং কাতারের সীমানার বাইরে marker যেতে না পারা পরীক্ষা |
| Qatar Route Simulation | WGS-84 waypoint interpolation, Qatar polygon validation, server-time playback, Pause/Resume ও লাইসেন্স expiry আছে। VPS-এ marker-এর দূরত্ব বাড়া ও Pause/Resume যাচাই হয়েছে | Chrome–Android অবস্থান ও সময় তুলনা, অপ্রাপ্য map tile-এর fallback, static pin ও duplicate waypoint regression পরীক্ষা |

## Subgraph 4 · Configuration and Diagnostics

| ডায়াগ্রামের অংশ | বর্তমান বাস্তবায়ন | পরিকল্পনা ও পরীক্ষা |
|---|---|---|
| Shared Config Keys | Android build-এ `PORTAL_URL` এবং FastAPI-তে `PORTAL_DOMAIN` আছে। কাতার সময় ও playback freshness-এর কিছু মান React-এ আছে | server-owned versioned DTO-তে timezone, playback speed ও freshness limit নির্ধারণ। Chrome ও Android একই contract version পড়ে কি না যাচাই |
| Signed Config Snapshot | ক্লায়েন্ট HTTPS-এ live board নেয়। server clock থেকে লাইসেন্স ও শিফট গণনা করে এবং তথ্য পুরোনো হলে preview থামে | Offline caching দরকার হলে server-signed, স্বল্পমেয়াদি, tenant/operator-scoped assignment snapshot যোগ করার পরিকল্পনা। পরিবর্তিত payload, অন্য সদস্যের snapshot, expiry ও পুরোনো version প্রত্যাখ্যান পরীক্ষা |
| Root Commands & SELinux Guard | বর্তমান Android ক্লায়েন্ট সাধারণ HTTPS WebView ও foreground location permission দিয়ে কাজ করে। app-level simulation-এর জন্য root dependency নেই | Supported Android version, location permission ও WebView readiness দেখানো। এই অ্যাপের রিলিজ শর্তে system-wide location পরিবর্তন বা root/SELinux অপারেশন অন্তর্ভুক্ত করা হয়নি |
| Environment & Risk Status | `/api/health` PostgreSQL ও Redis পরীক্ষা করে। পোর্টাল license expiry, শেষ sync, GPS permission error ও Last contact দেখায় | সাধারণ Diagnostics পেজে build version, API reachability, last sync, active assignment ও স্থগিত হওয়ার কারণ দেখানো। ডায়াগনস্টিকসে টোকেন বা GPS রিডিং প্রকাশ না পাওয়ার পরীক্ষা |

## Subgraph 5 ও 6 · Runtime এবং লোকেশন গোপনীয়তা

| ডায়াগ্রামের অংশ | বর্তমান সোর্স ও বাস্তবায়নের সিদ্ধান্ত |
|---|---|
| Hook dispatcher, system location hooks, direct pump ও app/step hooks | AnyDoor-এর নিজস্ব map marker, operator shift ও entitlement-এর মধ্যে পরীক্ষার পরিধি। উদাহরণ রুট নিজস্ব renderer-এ চলে। সিস্টেমব্যাপী লোকেশন, অন্য অ্যাপের সংকেত বা step counter পরিবর্তনের মডিউল নেই। |
| Runtime state ও signed snapshot | FastAPI লাইসেন্স ও প্রতিষ্ঠানের অনুমতি যাচাই করে। React সক্রিয় শিফট, বিরতি, শেষ sync ও route interpolation পরিচালনা করে। API সংরক্ষণের আগে WGS-84 রুট কাতার polygon দিয়ে যাচাই করে। অফলাইন দরকার হলে নিজের ক্লায়েন্টে স্বল্পমেয়াদি signed assignment snapshot পরীক্ষা করা হবে। |
| Telecom ও Bluetooth privacy | বর্তমান অ্যাপের foreground location permission এবং স্পষ্ট GPS share প্রবাহ ব্যবহারকারীর নিয়ন্ত্রণে। অপারেটর সর্বশেষ শেয়ার করা রিডিং প্রত্যাহার করতে পারেন। Heartbeat-এ সময় সেভ হয়। |

গ্রহণযোগ্যতার পরবর্তী পরীক্ষা হলো একই ফোনে Qatar SIM ও Wi-Fi দিয়ে HTTPS heartbeat, তারপর Manager-এর GPS পেজে শেয়ার ও প্রত্যাহারের ফল মিলানো। সিমুলেশন ও GPS check-in আলাদা স্টেট।

## বর্তমান ডেটা প্রবাহ

```mermaid
flowchart LR
    Manager[Manager portal] -->|লাইসেন্স, রুট ও শিফট| API[FastAPI]
    Operator[Operator WebView] -->|লগইন ও অ্যাসাইনমেন্ট| API
    Operator -->|ফোন heartbeat| API
    Operator -->|সম্মতিতে একবার GPS check-in| API
    API -->|স্থায়ী রেকর্ড ও Last contact| DB[(PostgreSQL)]
    API -->|সেশন ও লগইন সীমা| Cache[(Redis)]
    Manager -->|সর্বশেষ check-in দেখেন| API
```

GPS check-in কেবল Operator-এর স্পষ্ট Share অ্যাকশনের পর সেভ হয়। Heartbeat দিয়ে ডিভাইসের যোগাযোগের সময় জানা যায়। Simulation marker অ্যাসাইনমেন্ট ধরে গণনা করা হয়।

## বাস্তবায়নের ক্রম

| অগ্রাধিকার | কাজ | গ্রহণযোগ্যতার পরীক্ষা |
|---|---|---|
| P0 | VPS-এর বর্তমান end-to-end যাচাই | একই প্রতিষ্ঠানে প্ল্যান থেকে রুট ও শিফট বরাদ্দ। Operator শিফটে marker চলতে দেখে Pause করেন। আলাদা GPS check-in পাঠালে Manager একই স্থানাঙ্ক, accuracy ও দুই timestamp দেখেন |
| P0 | পাবলিক HTTPS ও প্রকৃত ফোন | একবার pairing করে Wi-Fi ও Qatar SIM-এ একই device row-এর Last contact এগোয়। লাইসেন্স revoke হলে পরের heartbeat প্রত্যাখ্যাত হয় |
| P1 | Device identity ও lifecycle | Keystore key pair দিয়ে enrollment, session/credential expiry, পুনঃনিবন্ধন ও প্রত্যাহার যাচাই। Background sync যোগ করার আগে foreground/offline আচরণ নির্ধারণ |
| P1 | শিফট API ও একক সময়ের নিয়ম | রাত পেরোনো শিফট, ব্যক্তিগত বনাম দলীয় অগ্রাধিকার, Pause, মেয়াদ ও stale data-এর জন্য ওয়েব ও Android-এ একই ফল |
| P2 | Geocoding, OTP ও বিপণন প্রবাহ | ইংরেজি ও আরবি query কাতারের ফল দেয়। OTP যোগ হলে expiry ও replay পরীক্ষা। বিলিং যোগ হলে একই webhook থেকে একবারই entitlement পরিবর্তন |

লোকাল স্টেজিংয়ে Operator Resume এবং GPS preview/share অবস্থার উন্নয়ন পরীক্ষা হয়েছে। VPS ও বাস্তব ফোনের গ্রহণযোগ্যতার পরীক্ষা খোলা আছে। বিস্তারিত [PRODUCT-TODO.md](PRODUCT-TODO.md)।

Diagnostics পেজ তিনটি ভূমিকায় যোগ হয়েছে। লোকাল Chrome-এ build label, API ready, নিয়ন্ত্রিত 503 এবং সংযোগ পুনরুদ্ধার যাচাই হয়েছে। Android–Chrome route parity পরীক্ষায় Android WebView প্রস্তুত হওয়ার সময়সীমা পেরিয়েছে, তাই জোড়া অবস্থান ও সময়ের ফল এখনও বাকি।

## Part 2 · Work-Time Schedule Engine

| চাহিদা | বর্তমান আচরণ | বাকি কাজ |
|---|---|---|
| Qatar সাপ্তাহিক ও রাত-পেরোনো শিফট | Manager দিন, সময় ও রুট সেভ করেন। Chrome পরীক্ষায় Qatar midnight অতিক্রম, শিফট শেষ এবং লাইসেন্স cutoff পাস। | একই দিনে দুটি আলাদা window এবং overlap-এ ব্যক্তিগত বনাম দলীয় শিফট পরীক্ষা। একই স্তরে বর্তমান ক্রম shift ID অনুযায়ী। |
| শিফটভিত্তিক রুট, লোকেশন ও গতি | শিফটের সঙ্গে এক-পয়েন্ট preset বা রুট যুক্ত করা যায়। | শিফটভিত্তিক playback speed সেভ করে একই timeline-এ Chrome ও Android WebView মিলানো। |
| Off-shift ও grace | শিফট শেষ, লাইসেন্স expiry বা ১৫ সেকেন্ড stale sync-এ পোর্টালের playback থামে। ডিভাইসের GPS স্বাভাবিক থাকে এবং Operator চাইলে আলাদা check-in শেয়ার করেন। | Map animation-এ চাইলে visual fade পরীক্ষা। Fade চললেও শেষ সময়ের পর marker অবস্থান আর এগোবে না। |
| Manual override | Operator ৩০ মিনিট Pause ও Resume করতে পারেন। Manager lock API-তেও কার্যকর। | Temporarily switch route বা schedule override-এর policy, মেয়াদ ও audit নির্ধারণ। Active assignment, entitlement ও manager lock বহাল থাকবে। |
| Manager schedule push | Manager পুরো টিম বা নির্দিষ্ট সদস্যকে বরাদ্দ করেন। Operator polling-এ পরিবর্তন পান। | খোলা Chrome ও Android session-এ রুট বদল, reassign এবং lock-এর propagation time মাপা। |

## Part 3 · Risk & Security

| ঝুঁকি | বর্তমান নিয়ন্ত্রণ | পরবর্তী যাচাই বা নকশা |
|---|---|---|
| License ও billing bypass | Plan expiry, seat এবং revoke সার্ভারে কার্যকর। | Modified client দিয়েও নতুন assignment, pairing বা heartbeat access পাওয়া যায় কি না staging-এ পরীক্ষা। Offline ব্যবহারের প্রয়োজন হলে স্বল্পমেয়াদি, key-bound signed assignment-এর contract নির্ধারণ। |
| Clock rollback ও replay | Playback সময় server time ও monotonic browser clock থেকে হিসাব করে। Pairing code একবার ব্যবহারযোগ্য। | Wall-clock পরিবর্তন, stale response, sleep ও restart-এ fresh sync ছাড়া playback চালু হয় কি না পরীক্ষা। |
| Credential interception | Staging-এ TLS chain যাচাই হয়েছে। Android production build system trust ব্যবহার করে। Pairing code-এর hash রাখা হয় এবং মেয়াদ ১০ মিনিট। | Public HTTPS verify। SPKI pinning প্রয়োজন হলে backup pin, certificate rotation ও recovery test নির্ধারণ। Provisioning-এর জন্য login OTP দরকার হলে আলাদা flow হিসেবে নকশা। |
| Device cloning ও sharing | Device seat, credential hash, পৃথক revoke এবং slot পুনর্ব্যবহার যাচাই হয়েছে। | Android Keystore key pair ও challenge-response proof of possession নিয়ে নকশা। অন্য ফোনে credential কপি, challenge replay ও device replacement পরীক্ষা। |
| Geofence | Backend bounding rectangle-এর পাশাপাশি Qatar polygon দিয়ে পুরো রুটের geometry যাচাই করে। | দুই waypoint ভেতরে থাকলেও মাঝের segment বাইরে গেলে প্রত্যাখ্যান পরীক্ষা। প্রয়োজন হলে প্রতিষ্ঠানের sub-zone এবং GPS স্থানাঙ্ক ছাড়া rejection audit যোগ। |

এই পরিকল্পনার Android অংশ AnyDoor-এর নিজস্ব map simulation ও সম্মতিভিত্তিক GPS check-in-এ প্রযোজ্য। System-wide location injection, mock flag লুকানো, Wi‑Fi/GNSS/cell/BLE বা step signal পরিবর্তন এবং অ্যাপভিত্তিক detection bypass এই কাজের আওতার বাইরে।
