# AnyDoor Qatar — সিস্টেম ডিজাইন ও রিলিজ TODO

৫ ডিসেম্বর ২০২৬। ভিত্তি: AnyDoor Qatar Master Blueprint v6, বর্তমান FastAPI ও React কোড, PostgreSQL স্কিমা এবং লোকাল স্টেজিংয়ের ফল।

## গ্রাহকের যাত্রা

একজন B2C গ্রাহক নিজের জন্য একটি মেয়াদি প্ল্যান কিনবেন, ফোন যুক্ত করবেন এবং নিজের শিফট ও রুট বেছে নেবেন। B2B গ্রাহকের ক্ষেত্রে প্রতিষ্ঠান প্ল্যান কিনবে, ম্যানেজার অপারেটরদের আসন বরাদ্দ করবেন, আর অপারেটর ফোনে নিজের শিফট ও রুট পাবেন। প্ল্যাটফর্ম অ্যাডমিন বিক্রি, মেয়াদ ও প্রতিষ্ঠানের মোট বরাদ্দ নিয়ন্ত্রণ করবেন। একই সাইন-ইন থেকে ভূমিকা অনুযায়ী তিনটি আলাদা কাজের জায়গা খোলা যায়।

| অংশ | এখন যা আছে | বিক্রিযোগ্য পণ্যে যা যোগ করতে হবে |
|---|---|---|
| ওয়েব পোর্টাল | সুপার অ্যাডমিনের প্রতিষ্ঠান নির্বাচন, ম্যানেজারের শিফট ও লাইসেন্স, অপারেটরের অ্যাসাইনমেন্ট ও ৩০ মিনিট বিরতি | ক্রেতার প্ল্যান, নবায়ন, আমন্ত্রণ এবং ফোন অ্যাক্টিভেশন |
| FastAPI ও PostgreSQL | প্রতিষ্ঠানভিত্তিক রেকর্ড, প্রতি লাইসেন্সে ডিভাইস সীমা, প্রত্যাহার, অডিট ও শেষ যোগাযোগের সময় | কেনা আসন ও ফিচারের হিসাব, ডিভাইসের নিজস্ব অ্যাসাইনমেন্ট API |
| Redis | লগইন সেশন ও লগইন প্রচেষ্টার সীমা | বিলিং ও লাইসেন্সের স্থায়ী হিসাব PostgreSQL-এ থাকবে |
| লোকেশন | WGS-84 পিন ও রুট সংরক্ষণ এবং কাতারের সীমানা যাচাই | ওয়েবে চলমান রুট প্রিভিউ তৈরি হয়েছে। Android ক্লায়েন্ট বাকি। বর্তমান heartbeat শুধু শেষ যোগাযোগের সময় আপডেট করে |

## সার্ভিস বিক্রির পদ্ধতি

প্রথম পাইলটে একটি প্রতিষ্ঠানকে লিখিত কোটেশন ও ম্যানুয়াল ইনভয়েস দেওয়া যায়। কোটেশনে সেবার মেয়াদ, আসনসংখ্যা, প্রতি আসনে অনুমোদিত ডিভাইস, সাপোর্ট এবং কোন ফিচার সরবরাহ হবে তা থাকবে। মূল্য QAR-এ ব্যবসার মালিক নির্ধারণ করবেন। পেমেন্ট নিশ্চিত হলে অ্যাডমিন প্রতিষ্ঠান ও ম্যানেজার তৈরি করবেন। সুপার অ্যাডমিন Paid plan থেকে প্রতিষ্ঠানের আসন, প্রতি সদস্যের ডিভাইস সীমা ও শেষ তারিখ সেট করেন। ম্যানেজার সেই সীমার মধ্যে সদস্যকে লাইসেন্স দেন। প্রতি সক্রিয় সদস্য লাইসেন্সে একটি আসন লাগে। মেয়াদ কাতার সময়ের শেষ তারিখ পর্যন্ত কার্যকর। পুরোনো প্রতিষ্ঠানের জন্যও অ্যাডমিনকে প্ল্যান দিতে হবে; প্ল্যান ছাড়া লাইসেন্স ইস্যু, ডিভাইস নিবন্ধন ও heartbeat বন্ধ থাকে।

প্রস্তাবিত স্থায়ী হিসাব: প্ল্যান → প্রতিষ্ঠানের সাবস্ক্রিপশন → সদস্যের লাইসেন্স → নিবন্ধিত ডিভাইস। ইনভয়েসে বিক্রির সময়কার মূল্য, পরিমাণ ও মেয়াদ সংরক্ষণ করতে হবে। নবায়নে একই সাবস্ক্রিপশনের মেয়াদ বাড়বে। পেমেন্ট ব্যর্থ হলে গ্রাহক অবস্থা দেখতে পাবেন। পেমেন্ট প্রদানকারী ও মূল্য এখনো নির্ধারিত হয়নি।

## লোকেশন সিমুলেশন কীভাবে চলবে

ওয়েব পোর্টালে ম্যানেজার AnyDoor-এর নিজস্ব মানচিত্রে রুট **সিমুলেশন** হিসেবে দেখবেন। ম্যানেজার দোহায় কয়েকটি waypoint, চলার গতি ও কাতার সময়ের শিফট বেছে নেবেন। সার্ভার সম্পূর্ণ পথটি সীমানার মধ্যে আছে কি না যাচাই করবে। অনুমোদিত ফোন শুধু নিজের কার্যকর অ্যাসাইনমেন্ট পাবে। ক্লায়েন্ট প্রতিটি পথখণ্ডের দৈর্ঘ্য ও অতিবাহিত সময় থেকে পরবর্তী অবস্থান হিসাব করে মার্কার সরাবে। স্থির পিন একই জায়গায় থাকবে। বিরতি, শিফট শেষ, লাইসেন্স প্রত্যাহার বা অনুমোদনের মেয়াদ শেষ হলে প্রিভিউ থামবে।

উদাহরণ: ৬০০ মিটার পথে ২ মিটার/সেকেন্ড গতিতে ১৫০ সেকেন্ডে মার্কার অর্ধেক পথ যাবে, ৩০০ সেকেন্ডে গন্তব্যে পৌঁছাবে। এটি ফোনের **প্রকৃত অবস্থানের প্রমাণ নয়**। বাস্তব উপস্থিতি দরকার হলে আলাদা সম্মতিভিত্তিক চেক-ইনে GPS পরিমাপ, নির্ভুলতা ও সময় রাখতে হবে। v6-এ বর্ণিত Android সিস্টেমব্যাপী লোকেশন পরিবর্তনের তুলনায় এখানে বাস্তবায়নের পরিধি AnyDoor-এর নিজস্ব প্রিভিউ ও নিয়ন্ত্রিত টেস্ট ক্লায়েন্টে সীমিত। বর্তমানে রিপোজিটরিতে Android অ্যাপ নেই।

## অগ্রাধিকার ও গ্রহণযোগ্যতার পরীক্ষা

- [x] **লোকাল পোর্টাল ও অবকাঠামো।** Chrome-এ লগইন, রাত পেরোনো শিফট ও পুনরায় লোড যাচাই হয়েছে। PostgreSQL ব্যাকআপ পুনরুদ্ধার এবং Redis ও ডাটাবেস সাময়িক বন্ধের পর পুনরায় সংযোগ পরীক্ষা হয়েছে।
- [x] **ডিভাইস আসনসীমা।** স্টেজিংয়ে দুই আসনের লাইসেন্সে ছয়টি সমান্তরাল API অনুরোধে দুটি নিবন্ধন সফল। লাইসেন্স প্রত্যাহারের পর দুটি টোকেনই প্রত্যাখ্যাত।
- [ ] **P0 · বাস্তব ফোন।** একই ডিভাইস আইডিতে প্রথমে Qatar SIM এবং পরে Wi-Fi দিয়ে heartbeat পাঠিয়ে ড্যাশবোর্ডে দুটি ক্রমবর্ধমান সময় মিলাতে হবে। নেটওয়ার্ক নির্বাচন ফোনে যাচাই করতে হবে। লগে bearer token রাখা যাবে না।
- [x] **P0 · বিক্রির সীমা।** অ্যাডমিন কিনে দেওয়া দুই আসনের প্ল্যানে দুই সদস্য বরাদ্দ করতে পারবেন। ম্যানেজারের তৃতীয় বরাদ্দ ও নিজের প্ল্যানের মেয়াদ বাড়ানোর চেষ্টা API প্রত্যাখ্যান করবে। স্টেজিংয়ে শেষ খালি আসনের জন্য চারটি সমান্তরাল অনুরোধে একটি সফল, তিনটি HTTP 409। প্ল্যানের চেয়ে দীর্ঘ লাইসেন্স, ম্যানেজারের প্ল্যান পরিবর্তন ও মেয়াদোত্তীর্ণ প্ল্যানের heartbeat প্রত্যাখ্যান যাচাই হয়েছে।
- [ ] **P1 · শিডিউল সরবরাহ।** ফোন অ্যাক্টিভেশন ও সদস্যভিত্তিক অ্যাসাইনমেন্ট API তৈরি। ব্যক্তিগত ও দলীয় শিফট একসঙ্গে পড়লে কোনটি কার্যকর হবে তা নির্ধারণ। রাত পেরোনো শিফট, ম্যানেজার লক, বিরতি ও মেয়াদোত্তীর্ণ অফলাইন অনুমোদন পরীক্ষা।
- [x] **P1 · ওয়েব সিমুলেশন প্রিভিউ।** সংরক্ষিত দোহা পিন ও তিন waypoint-এর ৬ মিটার রুট Chrome-এ চালিয়ে মার্কারের চলা, বিরতিতে স্থির থাকা, গতি পরিবর্তন, শেষ বিন্দু ও রিসেট যাচাই হয়েছে। এটি ম্যানেজারের ম্যানুয়াল প্রিভিউ।
- [x] **P1 · অপারেটরের ওয়েব প্লেব্যাক।** ব্যক্তিগত শিফট দলীয় শিফটের আগে কার্যকর হয়। কাতার সময় শনিবার ২৩:৫৯:৫৮ থেকে রবিবার ০০:০০:০৪ শিফটে Chrome-এ স্বয়ংক্রিয় শুরু, মধ্যরাত পেরিয়ে চলা ও শেষে থামা যাচাই হয়েছে। আলাদাভাবে অপারেটরের Pause API ও মধ্যরাতে লাইসেন্সের মেয়াদ শেষের পরীক্ষা পাস করেছে। পরীক্ষায় সার্ভারের সময় ব্রাউজারে নিয়ন্ত্রিত ছিল; সাইন-ইন, অ্যাসাইনমেন্ট, লাইসেন্স ও বিরতি স্টেজিং API থেকে এসেছে। ওয়েব ও Android প্লেব্যাক শিফটের শুরু বা বিরতি শেষের সময় থেকে অতিক্রান্ত দূরত্ব হিসাব করে। ১৫ সেকেন্ড নতুন অনুমোদন না পেলে প্রিভিউ বন্ধ হয়।
- [ ] **P1 · Android ক্লায়েন্ট।** HTTPS WebView অ্যাপ তৈরি হয়েছে এবং স্টেজিং APK-এর স্বাক্ষর যাচাই হয়েছে। ওয়েব ও Android একই অপারেটর UI এবং সার্ভারের সময় ব্যবহার করে। Android এমুলেটর ও ডেস্কটপ Chrome-এ একই রুটের দূরত্ব, WGS-84 অবস্থান ও সময় তুলনার পরীক্ষা প্রস্তুত। নতুন সিঙ্ক না এলে প্রিভিউ বন্ধ হয়ে শেষ সিঙ্কের কাতার সময় দেখায়। ডেস্কটপ Chrome-এ রাত পেরোনো শিফট, বিরতি ও মেয়াদ আবার যাচাই হয়েছে। WSL পুনরায় চালু করে কম RAM ও দুই CPU-তে Android 35 এমুলেটর বুট হয়েছে। স্বাক্ষরিত APK ইনস্টল হয়েছে এবং Android WebView-এ স্টেজিং পোর্টাল খুলেছে। দুই ক্লায়েন্টের পরীক্ষার জন্য PostgreSQL-এ নমুনা শিফট তৈরি করার সময় WSL সংযোগ আবার টাইমআউট হয়েছে। ৪৮০×৮০০ ডিসপ্লে ও ১২৮০ MiB RAM-এ পুনঃপরীক্ষায় Android বুট, APK চালু ও স্টেজিং ওয়েবভিউ লোড হয়েছে। HTTPS স্বাস্থ্য পরীক্ষা প্রস্তুত দেখালেও পরীক্ষার ডেটা তৈরি করতে Windows থেকে WSL-এর Docker কমান্ডে আবার WSAETIMEDOUT এসেছে। তাই Android-এ শিফট, বিরতি, মেয়াদ ও মার্কারের অবস্থান-সময়ের তুলনা এখনও যাচাই বাকি।
- [ ] **P1 · পেইড পাইলট।** ম্যানুয়াল পেমেন্ট নিশ্চিতকরণ থেকে আসন বরাদ্দ, নবায়ন, মেয়াদ শেষ ও প্রত্যাহার পর্যন্ত একটি পরীক্ষামূলক অর্ডার সম্পন্ন করা। বিক্রয় ও অনুমতি পরিবর্তনের অডিট মিলিয়ে দেখা।
- [ ] **P2 · স্বয়ংক্রিয় বিক্রি।** B2C সাইনআপ, B2B আমন্ত্রণ, checkout ও স্বাক্ষর যাচাইকৃত পেমেন্ট webhook। একই পেমেন্ট ইভেন্ট দুবার এলেও একবারই মেয়াদ বা আসন যোগ হবে।
- [ ] **রিলিজ · VPS।** VPS-এ SSH tunnel দিয়ে পোর্টাল চলছে এবং Map view পরিবেশন যাচাই হয়েছে। পাবলিক ডোমেইন, বিশ্বস্ত HTTPS, VPS-এর বাইরের ব্যাকআপ পুনরুদ্ধার ও প্রকৃত ফোনে পরীক্ষা বাকি।







## ফোন যুক্ত করা ও রাস্তার মানচিত্র

- [x] Operator-এর সক্রিয় অ্যাসাইনমেন্টে OpenStreetMap রাস্তার টাইলের ওপর রুট ও সিমুলেশনের মার্কার যোগ হয়েছে।
- [x] Manager-এর একবার ব্যবহারযোগ্য ফোন কোড ও Android WebView-এর Connect this phone যোগ হয়েছে। কোড ১০ মিনিট বৈধ, নির্দিষ্ট অপারেটরের লাইসেন্সে বাঁধা এবং ডিভাইসের আসনসীমা মানে।
- [x] লোকাল স্টেজিংয়ে Android পরিচয় দেওয়া Chrome দিয়ে pairing, ব্যবহৃত কোড প্রত্যাখ্যান, দুটি স্বয়ংক্রিয় heartbeat এবং Manager-এর Last contact এগোনো যাচাই হয়েছে।
- [ ] নতুন APK এমুলেটরে ইনস্টল হয়েছে। এমুলেটর চালু অবস্থায় WSL স্টেজিং সংযোগে টাইমআউট হওয়ায় Android থেকে সম্পূর্ণ pairing যাচাই বাকি। স্টেজিং পুনরুদ্ধারের পর Chrome-এ রাস্তার টাইলের সফল HTTP প্রতিক্রিয়া নিশ্চিত হয়েছে।


## সম্মতিভিত্তিক GPS check-in

- [x] Operator নিজে Get current location চাপলে একটি অবস্থান রিডিং নেয়। অক্ষাংশ, দ্রাঘিমাংশ, আনুমানিক নির্ভুলতা ও ধারণের সময় দেখার পর Share GPS check-in চাপলে পাঠানো হয়। Discard বা অনুমতি প্রত্যাখ্যান করলে রিডিং পাঠানো হয় না।
- [x] PostgreSQL প্রতি সদস্যের সর্বশেষ রিডিং রাখে। একই প্রতিষ্ঠানের Manager ও Super Admin GPS check-ins পেজে ধারণ ও সার্ভারে পৌঁছানোর সময় দেখতে পারেন। Operator নিজের সর্বশেষ শেয়ার করা রিডিং দেখতে পারেন।
- [x] লোকাল Chrome-এ নিয়ন্ত্রিত স্থানাঙ্ক দিয়ে অনুমতি প্রত্যাখ্যান, বাতিল, সম্মতিসহ শেয়ার, রিলোড ও ম্যানেজারের দৃশ্যমানতা পরীক্ষা হয়েছে। PostgreSQL ইন্টিগ্রেশনে ভুল ও পুরোনো রিডিং, পুনরায় একই রিডিং, এবং অন্য প্রতিষ্ঠানের অ্যাক্সেস পরীক্ষা হয়েছে।
- [x] Android WebView-এর নির্ধারিত HTTPS origin-এর জন্য foreground location permission যোগ হয়েছে ও স্টেজিং APK-এর স্বাক্ষর যাচাই হয়েছে।
- [ ] বাস্তব Android ফোনে অনুমতি, GPS রিডিং এবং Manager পোর্টালে ফল যাচাই। VPS রিলিজের পর একই পরীক্ষা পুনরাবৃত্তি।

## Cloud SaaS ও Android diagram যাচাই

[আর্কিটেকচার গ্যাপ ও গ্রহণযোগ্যতার পরীক্ষা](ARCHITECTURE-GAP.md)-তে ডায়াগ্রামের প্রতিটি অংশ বর্তমান সোর্সের সঙ্গে মিলিয়ে দেখা হয়েছে।

- [ ] **P0 · VPS যাচাই সম্পূর্ণ।** ৬ ডিসেম্বর ২০২৬-এ VPS-এর operator@example.com সেশনে Doha Test Shift ও Doha Test Route যাচাই। Resume-এর পর marker ২.২৯ থেকে ৩.৪৬ মিটার এগিয়েছে। Pause চাপলে marker সরেছে এবং Pause ends ০১:৪৮:১২ Qatar time দেখা গেছে। দ্বিতীয়বার Resume-এ Playing এবং marker ফিরে এসেছে। Operator পোর্টালে Last shared check-in দেখা যায়নি। সফল GPS share ও Manager-এ একই স্থানাঙ্ক, accuracy এবং ধারণের সময় মিলানো বাকি।
- [ ] **P0 · পাবলিক HTTPS ও প্রকৃত ফোন।** একই ফোনে Wi-Fi ও Qatar SIM-এর heartbeat, পুনঃসংযোগ ও revoke পরীক্ষা।
- [ ] **P1 · Android device identity।** Keystore key pair-ভিত্তিক enrollment, dedicated assignment API ও background sync-এর প্রয়োজন নির্ধারণ।
- [ ] **P1 · একক schedule contract।** সার্ভারের কার্যকর শিফট ও মেয়াদ থেকে Chrome ও Android-এ একই marker, Pause ও off-shift ফল যাচাই।
- [ ] **P2 · কাতার geocoding ও OTP।** প্রয়োজন হলে live geocoding ও OTP যোগ করে দেশ-সীমা, মেয়াদ ও replay পরীক্ষা।

## P0 পরীক্ষার নিয়ন্ত্রণ ও GPS প্রতিক্রিয়া

- [x] Operator এখন সক্রিয় বিরতির মধ্যে Resume simulation চাপতে পারেন। সার্ভার সদস্য ও প্রতিষ্ঠানের অনুমতি এবং manager lock যাচাই করে। Resume-এর পর নতুন playback epoch থেকে মার্কার চলে।
- [x] GPS preview ও সফল share আলাদা করে দেখানো হয়। রিডিংয়ের মেয়াদ পেরোলে নতুন রিডিং চাইবে। অবস্থানের অনুমতি, ডিভাইসের অবস্থান পাওয়া ও টাইমআউটের আলাদা বার্তা আছে।
- [x] লোকাল Chrome-এ রাত-পেরোনো shift start, marker movement, shift end, Pause, Resume ও license expiry পাস। অনুমতি প্রত্যাখ্যান, discard, explicit share এবং Manager-এর persisted GPS reading পাস। API, PostgreSQL, Redis, HTTPS এবং backup restore পরীক্ষাও পাস।
- [ ] এই রিলিজ VPS-এ প্রয়োগ করে একই Operator-এর marker, Resume এবং Manager-এর GPS রিডিং মিলিয়ে P0 বন্ধ করা।

## Location Simulation ও Configuration Diagnostics

- [x] **VPS route playback।** নতুন VPS বিল্ডে marker-এর অবস্থান এগোনো, Pause-এ marker সরানো ও Resume-এ আবার চলা যাচাই হয়েছে।
- [ ] **P0 · রুট মিল পরীক্ষা।** একই staging demo রুট ও সময় ব্যবহার করে Android WebView এবং Chrome-এর দুটি marker sample তুলনার স্ক্রিপ্ট তৈরি। Android 35 এমুলেটর ADB-তে দেখা গেলেও Android boot ও প্রস্তুত WebView-এর অপেক্ষা টাইমআউট হয়েছে। জোড়া অবস্থান ও সময়ের মাপ এখনও পাওয়া যায়নি।
- [ ] **P1 · in-app direction control।** Manager preview-তে প্রয়োজনে map-এর ভেতর দিক-নিয়ন্ত্রণ। reset, speed ও Qatar polygon-এ অবস্থান সীমাবদ্ধতা পরীক্ষা।
- [ ] **P1 · versioned playback settings।** Server থেকে timezone, speed ও freshness limit একবার নির্ধারণ করে দুই ক্লায়েন্টে একই আচরণ যাচাই।
- [x] **P1 · Diagnostics।** তিন ভূমিকায় API health, build label, client, location permission, Operator-এর শেষ sync, কার্যকর শিফট ও playback eligibility বা বন্ধের কারণ। লোকাল Chrome-এ ready, নিয়ন্ত্রিত HTTP 503 এবং reconnect/recovery তিন ভূমিকায় যাচাই হয়েছে।
- [ ] **P2 · signed offline snapshot।** অফলাইন ব্যবহার দরকার হলে মেয়াদযুক্ত ও সদস্যভিত্তিক signed snapshot এবং পরিবর্তন, মেয়াদোত্তীর্ণতা ও অন্য সদস্যের snapshot প্রত্যাখ্যান পরীক্ষা।

[Subgraph 3 ও 4-এর বিস্তারিত](ARCHITECTURE-GAP.md)

- [ ] **VPS Diagnostics ভূমিকা অনুযায়ী যাচাই।** ৬ ডিসেম্বর ২০২৬-এ Operator সেশনে API Ready, server build b90d8b2, Web browser, location permission Ask on use, last operator sync ০১:৫০:০২ কাতার সময়, Doha Test Shift এবং Route available for playback দেখা গেছে। Manager এবং Super Admin-এর VPS সেশন যাচাই বাকি। তিন ভূমিকায় লোকাল Chrome পরীক্ষা আগেই পাস করেছে।

## Subgraph 5 ও 6-এর Runtime ও গোপনীয়তা

- [x] AnyDoor-এর নিজস্ব map simulation-এ কাতার boundary, সক্রিয় শিফট, লাইসেন্স ও Pause/Resume বিধি বহাল। VPS-এ marker movement ও Pause/Resume পর্যবেক্ষণ হয়েছে।
- [x] Operator সর্বশেষ শেয়ার করা GPS check-in প্রত্যাহার করতে পারেন। নিশ্চিত করার আগে Keep check-in আছে। সার্ভার শুধু অনুরোধকারী Operator-এর নিজের নির্দিষ্ট রিডিং সরায়। লোকাল Chrome-এ নিশ্চিত প্রত্যাহারের পর Manager-এর তালিকা থেকে রিডিং সরে যাওয়া যাচাই হয়েছে। API-তে stale record ও manager withdrawal প্রত্যাখ্যানও পাস।
- [ ] **P0 · VPS গোপনীয়তা পরীক্ষা।** একই প্রতিষ্ঠানে GPS share, Manager-এর প্রদর্শন, তারপর Operator withdrawal ও Manager refresh-এ রিডিং সরে যাওয়া পরীক্ষা।
- [ ] **P0 · বাস্তব ডিভাইস।** একই ফোনে Qatar SIM ও Wi-Fi দিয়ে HTTPS heartbeat। Android ও Chrome-এ AnyDoor marker-এর অবস্থান ও সময় তুলনা।
- [ ] **P1 · config contract।** Server time, assignment, expiry ও route geometry দিয়ে একই preview state। Offline অধিকার প্রমাণিত হলে সীমিত signed snapshot ডিজাইন ও পরীক্ষা।

[Subgraph 5 ও 6-এর বিস্তারিত](ARCHITECTURE-GAP.md)

## Production readiness review

- [x] Local staging API. Tenant isolation, paid-plan expiry, concurrent seat allocation, device heartbeat ও license revocation পাস। একই license-এর একটি device revoke করে slot পুনর্ব্যবহার এবং অন্য প্রতিষ্ঠানের revoke আটকানো যাচাই হয়েছে।
- [x] Chrome. তিন ভূমিকায় sign-in, navigation ও Map view। Operator-এর Qatar midnight playback, shift end, Pause/Resume ও license cutoff। GPS permission, share, Manager view ও withdrawal। One-time pairing, replay rejection, automatic heartbeat, Last contact এবং Manager revoke পাস। ফোনের UI Chrome-এ Android user agent দিয়ে চালানো হয়েছে।
- [x] Infrastructure. Local HTTPS certificate chain, PostgreSQL dump restore ও shift checksum পাস। PostgreSQL ও Redis আলাদাভাবে থামিয়ে HTTP 503 এবং পুনরুদ্ধারে HTTP 200 দেখা গেছে।
- [x] API validation response থেকে সংবেদনশীল ইনপুট বাদ এবং API response-এ `Cache-Control: no-store`। Startup schema changes একই database lock-এর অধীনে চলে।
- [ ] Release candidate VPS-এ প্রয়োগ করে একই প্রতিষ্ঠানে GPS share, accuracy ও capture time মিলানো, withdrawal এবং তিন ভূমিকায় Diagnostics পরীক্ষা।
- [ ] Public hostname-এ HTTPS, বাস্তব Android ফোনে Qatar SIM ও Wi-Fi heartbeat, Chrome-এর সঙ্গে marker parity এবং production backup-এর off-host restore পরীক্ষা।

## Part 2 ও Part 3 · পরবর্তী কাজ

- [x] **P0 · Chrome schedule regression।** শনিবার–বৃহস্পতিবারের Qatar schedule দিয়ে শনিবারের 08:00–12:00 ও 13:00–18:00 split shift, মাঝের বিরতি, 18:00 cutoff এবং Qatar midnight অতিক্রমের পরীক্ষা পাস। Overlap-এ ব্যক্তিগত রুট অগ্রাধিকার পেয়েছে। Manager API দিয়ে রুট বদলানোর পর Operator-এর খোলা পেজে reload ছাড়াই নতুন রুট এসেছে।
- [x] **P0 · Staging APK build ও install।** APK নতুন করে build করা হয়েছে। `apksigner` দিয়ে signature যাচাই এবং Android 35 emulator-এ ADB install সফল। Android user 0-এর package path পাওয়া গেছে।
- [ ] **P0 · Android WebView regression।** Emulator boot flag পরে `1` হলেও activity launch-এ Android `Error type 3` দিয়েছে এবং package service `DEAD_OBJECT` ফিরিয়েছে। Compiled APK manifest-এ launcher activity আছে। WebView চালু হলে `android/compare-staging.cjs` দিয়ে overnight ও split shift, overlap, Manager update এবং client wall-clock rollback-এ Chrome-এর সঙ্গে marker position ও timing মিলাতে হবে। স্ক্রিপ্টে sample tolerance ২ মিটার ও ১ সেকেন্ড।
- [x] **P0 · Chrome clock ও freshness।** পেজের wall clock ২৪ ঘণ্টা পেছালেও marker এগিয়েছে। Board sync বন্ধ করে stale অবস্থায় marker সরে যাওয়া এবং fresh sync-এ ফিরে আসা যাচাই হয়েছে।
- [ ] **P0 · Device freshness।** বাস্তব device clock change, sleep ও restart-এর পর playback ও fresh sync যাচাই।
- [x] **P0 · Qatar route segment।** Staging API-তে দুই waypoint polygon-এর ভেতরে নিশ্চিত করা হয়েছে। মাঝের segment বাইরে যাওয়ায় route save HTTP 422 দিয়ে প্রত্যাখ্যাত হয়েছে।
- [ ] **P1 · Per-shift playback settings।** Backend-validated speed ও policy-controlled override। Override-এর expiry, audit, manager lock ও license cutoff পরীক্ষা।
- [ ] **P1 · Android identity।** Keystore challenge-response, replay rejection ও পুনঃনিবন্ধন পরীক্ষা। Public HTTPS ও certificate rotation যাচাই।
- [ ] **P2 · Offline প্রয়োজন মূল্যায়ন।** প্রয়োজন নিশ্চিত হলে সীমিত মেয়াদের signed assignment এবং reboot, অন্য device, expiry ও revocation আচরণের স্পেসিফিকেশন।

বর্তমান বাস্তবায়ন ও গ্রহণযোগ্যতার শর্ত [ARCHITECTURE-GAP.md](ARCHITECTURE-GAP.md)-তে আছে।

## Consent-based Live GPS

- [x] Paired Android app-এ Operator-এর স্পষ্ট Start/Stop। Foreground ছাড়লে sharing থামে। Endpoint প্রতি reading-এ device credential, Operator, প্রতিষ্ঠান ও সক্রিয় entitlement যাচাই করে।
- [x] Manager-এর Map view-এ live phone selector, marker, accuracy ও Qatar capture time। Stop সফল হলে Redis থেকে reading সরানো হয়। সংযোগ বিচ্ছিন্ন হলে সর্বশেষ গৃহীত reading ৪৫ সেকেন্ডের মধ্যে expire হয়। Heartbeat এবং manually shared GPS check-in আলাদা থাকে।
- [x] লোকাল HTTPS staging-এ Chrome Android user agent ও নিয়ন্ত্রিত geolocation দিয়ে consent-এর আগের blank state, একই paired row-তে দুটি reading ও marker movement, Operator-এর read প্রত্যাখ্যান, Stop-এর পর marker ছাড়া heartbeat, pairing replay rejection এবং device revoke পাস।
- [ ] নতুন build VPS-এ প্রয়োগ করে বাস্তব Android ফোনে Wi-Fi ও Qatar mobile data-তে একই device selector, নতুন অবস্থান, accuracy ও Qatar capture time মিলানো। Network switch-এ অ্যাপ foreground হারালে আবার Start করতে হবে। বর্তমান পরিবেশে ফোন ADB-তে সংযুক্ত ছিল না।

## Risk 7 ও Part 4 · বাস্তবায়নের ক্রম

- [ ] **P0 · Crash ও battery kill।** Android-এ app kill, force-stop, screen lock, battery saver ও reboot পরীক্ষা। তিনটি সময় আলাদাভাবে রেকর্ড করতে হবে — device Last contact, simulation-এর ১৫ সেকেন্ডের freshness limit, এবং Redis live reading-এর ৪৫ সেকেন্ড TTL। Manager-এর পরবর্তী refresh-এ পুরোনো marker সরবে। App পুনরায় খুললে fresh assignment নিতে হবে এবং live GPS-এর জন্য Operator-কে আবার Start চাপতে হবে। Hardware GPS স্বাভাবিক থাকবে। Background schedule sync প্রয়োজন হলে WorkManager-এর বিলম্বসহ আলাদা পরীক্ষা।
- [x] **P0 · PostgreSQL 16 rehearsal।** Populated legacy schema-তে additive migration দুবার চালিয়ে একই tenant/member/shift ID ও সম্পর্ক যাচাই। আলাদা database-এ dump restore করে organization, member, license, device ও shift সম্পর্কের checksum মিলেছে।
- [ ] **P1 · বিক্রয়যোগ্য plan ও license।** বিদ্যমান paid_plans-এর সঙ্গে QAR price, duration, device limit ও portal feature-সহ plan catalogue যুক্ত করা। License start/expiry, reset quota, sub-zone ও override policy API-তে প্রয়োগ। Suspended tenant, revoked device ও একই সময়ে শেষ seat দাবি করার পরীক্ষা।
- [ ] **P1 · Device, preset ও schedule।** devices-এ Keystore public-key enrollment ও reset audit পরিকল্পনা। presets-এ pin/route type ও creator, shifts-এ enabled flag, speed, license scope ও creator যোগ করা। বিদ্যমান team/personal priority, lock এবং overnight Qatar window-এর migration regression চালানো।
- [ ] **P1 · Versioned API।** GET/POST /api/v1/client/schedules, PATCH/DELETE by ID এবং POST /api/v1/admin/schedules/assign-এর request, response ও role matrix লিখতে হবে। Operator শুধু অনুমোদিত নিজের unlocked schedule বদলাতে পারবেন। Manager assignment ও lock একই tenant-এ সীমিত থাকবে। Legacy /api/shifts ও /api/board দিয়ে পুরোনো client চালিয়ে compatibility পরীক্ষা।
- [ ] **P1 · Heartbeat ও audit।** POST /api/v1/client/heartbeat-এ server time, effective shift ও preset version ফেরানোর contract। POST /api/v1/client/security/event-এ অনুমোদিত event type, authenticated device, rate limit, retention এবং tenant/time index। Location permission ছাড়াই heartbeat চলবে। Audit metadata-তে precise GPS বা credentials রাখা হবে না।
- [ ] **P2 · Offline entitlement।** Offline schedule চালানোর প্রয়োজন নিশ্চিত হলে Ed25519 signature, key rotation, expiry, device binding, replay ও reboot পরীক্ষা। Android-এর নিজস্ব app process-এ যাচাই হবে। System-wide hooks ও radio masking এই portal release-এর পরিধির বাইরে।

## Staging build · P0 ও P1

- [x] Chrome-এ shutdown-এর Stop request ও পরের sample আটকে page reload করার পর একই paired phone-এ নতুন Start দরকার হয়েছে। প্রথম rehearsal-এ disconnect থেকে Manager marker সরে যেতে ৪৩.৩ সেকেন্ড লেগেছে।
- [x] QAR catalogue create/update, purchased plan-এ price ও duration থেকে expiry, seat/device allowance, replacement quota এবং inactive tenant-এর access denial API regression-এ যাচাই। Catalogue মূল্য Super Admin নির্ধারণ করেন।
- [x] Versioned personal schedule create/read/replace/patch/delete, Manager assignment, bearer heartbeat-এ server time ও active shift, এবং allowlisted client security events যোগ হয়েছে। Personal schedule বদলাতে license permission লাগে এবং lock করা schedule মুছলে API প্রত্যাখ্যান করে।
- [ ] বাস্তব Android-এর force-stop, battery saver ও reboot আলাদা করে পরীক্ষা। প্রতি ক্ষেত্রে শেষ sample, Manager marker অদৃশ্য হওয়ার সময়, পুনরায় pairing বহাল ও নতুন consent দরকার কি না লিখতে হবে। ADB-তে ফোন পাওয়া যায়নি।
- [ ] Keystore enrollment, organization sub-zone policy এবং security event retention পরবর্তী কাজ। Offline playback-এর প্রয়োজন নিশ্চিত হলে P2 signed entitlement পরীক্ষা হবে।

### Qatar map and search acceptance criteria (FR-1–FR-8)

- [ ] FR-1/FR-2 — Verify Doha initial center, bounded panning and pin selection. Test Arabic and English queries for a landmark, municipality and zone/street/building address, including a no-match case. The local place directory provides partial coverage.
- [ ] FR-3 — Route entry now checks the required rectangle before submission. The API also checks the Qatar polygon and route segments. Verify a coastal crossing in the deployed UI and record the rejected segment. Apply these limits to simulated routes only.
- [ ] FR-4/FR-5 — Portal-only pin/joystick preview and road-following routes with selectable speeds. Measure input-to-render latency and verify the complete route geometry before playback.
- FR-6/FR-7 — Cross-app signal masking, mock-flag suppression and selective delivery to external apps are outside the portal simulation scope.
- [ ] FR-8 — Verify API readiness, build, last sync and shift status across roles on the deployed build. Keep device heartbeat, voluntary GPS sharing and simulated marker status separately identified.
- Doha route editor now supports direction buttons, click/center pin selection against the bundled polygon and bilingual lookup of The Plaza Doha by name or zone/street/building. Local geometry and address checks passed. VPS coastal segment response remains pending (SSH authentication denied). Full national address coverage and device UI acceptance remain pending.

### Operator road preview and shareable pins
- [x] Operator can save a selected Qatar pin and copy its OpenStreetMap marker link. Link coordinate and manual playback distance checks passed locally.
- [x] Start, ordered via stops and destination use OSRM driving geometry for the map and preview. Local Docker image built. Three Doha stops returned two legs and 84 geometry points; the built backend accepted that geometry. Duplicate and out-of-country stops returned validation errors. A fixture with valid endpoints and a boundary-crossing segment was rejected with 422.
- [ ] Deploy the updated image and verify Android share sheet, recipient map, via ordering and simulation in the Operator WebView. Validate routing-provider capacity and availability before production rollout.
