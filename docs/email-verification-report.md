# Founder Email Verification Report

Generated: 2026-12-07T15:16:52.229Z

## What this report does and does not prove

Every address in this database is **inferred from a pattern**, not read from a published contact page. The strongest general claim this report supports is domain-level MX evidence. An MX record does not prove that the inferred mailbox exists or that a message will be delivered.

An individual mailbox existing is a stronger claim, and it is only recorded in `verifiedEmail` when the domain's **own MX host on port 25** accepted the address **and** rejected a deliberately random local part at that same host. A relay such as `smtp.gmail.com` cannot answer this question: it accepts any recipient it may relay to, so its answer describes the relay, not the recipient. This report therefore never treats a relay response as evidence.

## Summary

- Founders checked: **71**
- Domains publishing MX records (domain-level evidence only): **70/71**
- Addresses matching the canonical firstname@domain pattern: **71/71**
- Direct MX probe on port 25: **0** tested, **0** accepted, **0** rejected, **0** inconclusive, **0** unreachable
- Catch-all probe at the same MX host: **0** domains tested, **0** accept arbitrary addresses, **0** reject them, **0** inconclusive
- Individual mailboxes proven to exist: **0**
- Rows updated in the database: **71**

## Confidence Model

| Signal | Points |
| --- | --- |
| Canonical firstname@domain pattern | +55 |
| Non-canonical but plausible local part | +35 |
| Domain publishes MX records | +15 |
| Company domain, not a free mail provider | +5 |
| Direct MX probe (port 25) accepted the address | +20 |
| Direct MX probe confirmed the host is catch-all | -30 |
| Direct MX probe rejected the address | score reset to 5 |

`verifiedEmail` is populated only when the direct probe accepted the address **and** the same host rejected a random local part. `emailDeliverable` records that the domain publishes MX records. `emailMethod` records which checks were actually run for that row.

## Per-Founder Detail

| Startup | Founder | Address | MX | Pattern | Direct probe | Catch-all | Probe code | Confidence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Acko | Varun Dua | varun@acko.com | yes | canonical | skipped | skipped | - | 75 |
| Ather Energy | Tarun Mehta | tarun@atherenergy.com | yes | canonical | skipped | skipped | - | 75 |
| Awiros | Abhijeet Jatav | abhijeet@awiros.com | yes | canonical | skipped | skipped | - | 75 |
| BharatPe | Ashneer Grover | ashneer@bharatpe.com | yes | canonical | skipped | skipped | - | 75 |
| BigBasket | Hari Menon | hari@bigbasket.com | yes | canonical | skipped | skipped | - | 75 |
| Blinkit | Albinder Dhindsa | albinder@blinkit.com | yes | canonical | skipped | skipped | - | 75 |
| Boat | Aman Gupta | aman@boatlifestyle.com | no | canonical | skipped | skipped | - | 60 |
| BrowserStack | Ritesh Arora | ritesh@browserstack.com | yes | canonical | skipped | skipped | - | 75 |
| Byjus | Byju Raveendran | byju@byjus.com | yes | canonical | skipped | skipped | - | 75 |
| Chargebee | Krish Subramanian | krish@chargebee.com | yes | canonical | skipped | skipped | - | 75 |
| CityMall | Angad Kikla | angad@citymall.in | yes | canonical | skipped | skipped | - | 75 |
| Coda Payments | Dinesh Kandaswamy | dinesh@codapayments.com | yes | canonical | skipped | skipped | - | 75 |
| Cred | Kunal Shah | kunal@cred.club | yes | canonical | skipped | skipped | - | 75 |
| CredAvenue | Gaurav Hinduja | gaurav@credavenue.com | yes | canonical | skipped | skipped | - | 75 |
| DeHaat | Shashank Kumar | shashank@dehaat.org | yes | canonical | skipped | skipped | - | 75 |
| DealShare | Vineet Rao | vineet@dealshare.in | yes | canonical | skipped | skipped | - | 75 |
| Delhivery | Pallav Pandey | pallav@delhivery.com | yes | canonical | skipped | skipped | - | 75 |
| Dream11 | Harsh Jain | harsh@dream11.com | yes | canonical | skipped | skipped | - | 75 |
| ETMoney | Mukesh Kalra | mukesh@etmoney.com | yes | canonical | skipped | skipped | - | 75 |
| ElasticRun | Sandeep Deshmukh | sandeep@elasticrun.com | yes | canonical | skipped | skipped | - | 75 |
| EpiFi | Ashish Shukla | ashish@epifi.com | yes | canonical | skipped | skipped | - | 75 |
| Farmtheory | Karthik Venkateswaran | karthik@farmtheory.in | yes | canonical | skipped | skipped | - | 75 |
| Fasal | Shailendra Tiwari | shailendra@fasal.co | yes | canonical | skipped | skipped | - | 75 |
| Fi | Sujith Narayanan | sujith@fi.money | yes | canonical | skipped | skipped | - | 75 |
| Freshworks | Girish Mathrubootham | girish@freshworks.com | yes | canonical | skipped | skipped | - | 75 |
| Groww | Lalit Keshre | lalit@groww.in | yes | canonical | skipped | skipped | - | 75 |
| Gupshup | Beerud Sheth | beerud@gupshup.io | yes | canonical | skipped | skipped | - | 75 |
| Hasura | Tanmai Gopal | tanmai@hasura.io | yes | canonical | skipped | skipped | - | 75 |
| INDmoney | Ashish Kashyap | ashish@indmoney.com | yes | canonical | skipped | skipped | - | 75 |
| InMobi | Naveen Tewari | naveen@inmobi.com | yes | canonical | skipped | skipped | - | 75 |
| InfraMarket | Souvik Sengupta | souvik@infra.market | yes | canonical | skipped | skipped | - | 75 |
| Jupiter | Jitendra Gupta | jitendra@jupiter.money | yes | canonical | skipped | skipped | - | 75 |
| Khatabook | Ravish Naresh | ravish@khatabook.com | yes | canonical | skipped | skipped | - | 75 |
| Krutrim | Bhavish Aggarwal | bhavish@krutrim.ai | yes | canonical | skipped | skipped | - | 75 |
| Licious | Vivek Gupta | vivek@licious.com | yes | canonical | skipped | skipped | - | 75 |
| Meesho | Vidit Aatrey | vidit@meesho.com | yes | canonical | skipped | skipped | - | 75 |
| Mensa Brands | Ananth Narayanan | ananth@mensabrand.com | yes | canonical | skipped | skipped | - | 75 |
| Mindtickle | Nikhil Gupta | nikhil@mindtickle.com | yes | canonical | skipped | skipped | - | 75 |
| Moglix | Rahul Garg | rahul@moglix.com | yes | canonical | skipped | skipped | - | 75 |
| Nykaa | Falguni Nayar | falguni@nykaa.com | yes | canonical | skipped | skipped | - | 75 |
| OYO | Ritesh Agarwal | ritesh@oyorooms.com | yes | canonical | skipped | skipped | - | 75 |
| OfBusiness | Asish Mohapatra | asish@ofbusiness.com | yes | canonical | skipped | skipped | - | 75 |
| OkCredit | Harsh Pokharna | harsh@okcredit.in | yes | canonical | skipped | skipped | - | 75 |
| Ola | Bhavish Aggarwal | bhavish@olaelectric.com | yes | canonical | skipped | skipped | - | 75 |
| OneCard | Anurag Sinha | anurag@onecard.in | yes | canonical | skipped | skipped | - | 75 |
| Open | Kunal Shah | kunal@open.money | yes | canonical | skipped | skipped | - | 75 |
| Paytm | Vijay Shekhar Sharma | vijay@paytm.com | yes | canonical | skipped | skipped | - | 75 |
| PhonePe | Sameer Nigam | sameer@phonepe.com | yes | canonical | skipped | skipped | - | 75 |
| PhysicsWallah | Alakh Pandey | alakh@pw.live | yes | canonical | skipped | skipped | - | 75 |
| Pine Labs | Deepak Jethi | deepak@pinelabs.in | yes | canonical | skipped | skipped | - | 75 |
| PolicyBazaar | Yashish Dahiya | yashish@policybazaar.com | yes | canonical | skipped | skipped | - | 75 |
| Portee | Amrit Acharya | amrit@portee.com | yes | canonical | skipped | skipped | - | 75 |
| Postman | Abhinav Asthana | abhinav@postman.com | yes | canonical | skipped | skipped | - | 75 |
| Procol | Sourabh Agrawal | sourabh@procol.io | yes | canonical | skipped | skipped | - | 75 |
| Razorpay | Harshil Mathur | harshil@razorpay.com | yes | canonical | skipped | skipped | - | 75 |
| Sarvam AI | Krishna Rangasayya | krishna@sarvam.ai | yes | canonical | skipped | skipped | - | 75 |
| SatSure | Prateep Basu | prateep@satsure.com | yes | canonical | skipped | skipped | - | 75 |
| Slice | Rajan Bajaj | rajan@sliceit.com | yes | canonical | skipped | skipped | - | 75 |
| Smallcase | Vasanth Kamath | vasanth@smallcase.com | yes | canonical | skipped | skipped | - | 75 |
| Swiggy | Sriharsha Majety | sriharsha@swiggy.com | yes | canonical | skipped | skipped | - | 75 |
| Unacademy | Gaurav Munjal | gaurav@unacademy.com | yes | canonical | skipped | skipped | - | 75 |
| Uni | Nitin Gupta | nitin@uni.cards | yes | canonical | skipped | skipped | - | 75 |
| Vahan | Vaibhav Agrawal | vaibhav@vahan.com | yes | canonical | skipped | skipped | - | 75 |
| Vyapar | Shubham Agrawal | shubham@vyapar.com | yes | canonical | skipped | skipped | - | 75 |
| Yotta | Piyush Agrawal | piyush@yotta.com | yes | canonical | skipped | skipped | - | 75 |
| Zepto | Aadit Palicha | aadit@zepto.com | yes | canonical | skipped | skipped | - | 75 |
| Zerodha | Nithin Kamath | nithin@zerodha.com | yes | canonical | skipped | skipped | - | 75 |
| Zetwerk | Rahul Sharma | rahul@zetwerk.com | yes | canonical | skipped | skipped | - | 75 |
| Zoho | Sridhar Vembu | sridhar@zoho.com | yes | canonical | skipped | skipped | - | 70 |
| Zomato | Deepinder Goyal | deepinder@zomato.com | yes | canonical | skipped | skipped | - | 75 |
| Zupe | Amrit Acharya | amrit@zupe.co | yes | canonical | skipped | skipped | - | 75 |
