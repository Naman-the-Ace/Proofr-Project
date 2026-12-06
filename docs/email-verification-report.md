# Founder Email Verification Report

Generated: 2026-12-06T19:48:44.398Z

## Summary

- Founders checked: **50**
- Domains publishing MX records: **47/50**
- Addresses matching the canonical firstname@domain pattern: **50/50**
- SMTP RCPT TO probe: **50** tested, **50** accepted, **0** rejected, **0** inconclusive, **0** errors
- Catch-all probe: **50** domains tested, **50** accept arbitrary addresses, **0** reject them, **0** inconclusive
- Rows updated in the database: **50**

## Confidence Model

| Signal | Points |
| --- | --- |
| Canonical firstname@domain pattern | +55 |
| Non-canonical but plausible local part | +35 |
| Domain publishes MX records | +15 |
| Company domain, not a free mail provider | +5 |
| SMTP RCPT TO accepted | +20 |
| Domain confirmed catch-all | -30 |
| SMTP RCPT TO rejected | score reset to 5 |

`verifiedEmail` is only populated when the server accepted the address **and** the domain is not catch-all, so it always means an individual mailbox was proven to exist. Every other address stays in `emailPattern` as a deliverable inference.

## Per-Founder Detail

| Startup | Founder | Address | MX | Pattern | Catch-all | SMTP | SMTP Code | Confidence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Acko | Varun Dua | varun@acko.com | yes | canonical | yes | accepted | 250 2.1.5 OK 5a478bee46e88-387521e5c89sm56456997eec.18 - gsmtp | 65 |
| BigBasket | Hari Menon | hari@bigbasket.com | yes | canonical | yes | accepted | 250 2.1.5 OK 5a478bee46e88-387521e1c55sm30684498eec.16 - gsmtp | 65 |
| Blinkit | Albinder Dhindsa | albinder@blinkit.com | yes | canonical | yes | accepted | 250 2.1.5 OK 5a478bee46e88-387521f1360sm33728961eec.20 - gsmtp | 65 |
| Boat | Aman Gupta | aman@boatlifestyle.com | no | canonical | yes | accepted | 250 2.1.5 OK 5a478bee46e88-38752204591sm39394051eec.21 - gsmtp | 50 |
| BrowserStack | Ritesh Arora | ritesh@browserstack.com | yes | canonical | yes | accepted | 250 2.1.5 OK 5a478bee46e88-387521e5e7dsm37316527eec.19 - gsmtp | 65 |
| Byjus | Byju Raveendran | byju@byjus.com | yes | canonical | yes | accepted | 250 2.1.5 OK 5a478bee46e88-3875226fa94sm31670412eec.29 - gsmtp | 65 |
| Chargebee | Krish Subramanian | krish@chargebee.com | yes | canonical | yes | accepted | 250 2.1.5 OK 5a478bee46e88-3875207ac8csm37633591eec.2 - gsmtp | 65 |
| CityMall | Angad Kikla | angad@citymall.in | yes | canonical | yes | accepted | 250 2.1.5 OK a92af1059eb24-1b5d6451976sm26242420c88.10 - gsmtp | 65 |
| Cred | Kunal Shah | kunal@cred.club | yes | canonical | yes | accepted | 250 2.1.5 OK 5a478bee46e88-3875218bd32sm32266761eec.9 - gsmtp | 65 |
| DealShare | Vineet Rao | vineet@dealshare.in | yes | canonical | yes | accepted | 250 2.1.5 OK 5a478bee46e88-3875224312fsm34301906eec.26 - gsmtp | 65 |
| Delhivery | Pallav Pandey | pallav@delhivery.com | yes | canonical | yes | accepted | 250 2.1.5 OK 5a478bee46e88-3875218bc9fsm32051154eec.6 - gsmtp | 65 |
| Dream11 | Harsh Jain | harsh@dream11.com | yes | canonical | yes | accepted | 250 2.1.5 OK a92af1059eb24-1b5d643dbd2sm28733944c88.6 - gsmtp | 65 |
| Dunzo | Kabeer Biswas | kabeer@dunzo.com | no | canonical | yes | accepted | 250 2.1.5 OK 5a478bee46e88-38751f0f658sm38575335eec.0 - gsmtp | 50 |
| ETMoney | Mukesh Kalra | mukesh@etmoney.com | yes | canonical | yes | accepted | 250 2.1.5 OK 5a478bee46e88-3875222ff7fsm36913634eec.25 - gsmtp | 65 |
| ElasticRun | Sandeep Deshmukh | sandeep@elasticrun.com | yes | canonical | yes | accepted | 250 2.1.5 OK 5a478bee46e88-3875224895asm33638955eec.27 - gsmtp | 65 |
| Fi | Sujith Narayanan | sujith@fi.money | yes | canonical | yes | accepted | 250 2.1.5 OK 5a478bee46e88-387521c17a3sm37326428eec.11 - gsmtp | 65 |
| Freshworks | Girish Mathrubootham | girish@freshworks.com | yes | canonical | yes | accepted | 250 2.1.5 OK a92af1059eb24-1b5d644109esm31896336c88.8 - gsmtp | 65 |
| Groww | Lalit Keshre | lalit@groww.in | yes | canonical | yes | accepted | 250 2.1.5 OK a92af1059eb24-1b5d643dbd2sm28736920c88.6 - gsmtp | 65 |
| Gupshup | Beerud Sheth | beerud@gupshup.io | yes | canonical | yes | accepted | 250 2.1.5 OK 5a478bee46e88-3875207adecsm37487993eec.3 - gsmtp | 65 |
| Hasura | Tanmai Gopal | tanmai@hasura.io | yes | canonical | yes | accepted | 250 2.1.5 OK 5a478bee46e88-387521e5c89sm56473652eec.18 - gsmtp | 65 |
| INDmoney | Ashish Kashyap | ashish@indmoney.com | yes | canonical | yes | accepted | 250 2.1.5 OK 5a478bee46e88-387521c17a3sm37330270eec.11 - gsmtp | 65 |
| InMobi | Naveen Tewari | naveen@inmobi.com | yes | canonical | yes | accepted | 250 2.1.5 OK 5a478bee46e88-3875221a4a3sm33444687eec.24 - gsmtp | 65 |
| InfraMarket | Souvik Sengupta | souvik@infra.market | yes | canonical | yes | accepted | 250 2.1.5 OK 5a478bee46e88-3875218bc9fsm32059244eec.6 - gsmtp | 65 |
| Jupiter | Jitendra Gupta | jitendra@jupiter.money | yes | canonical | yes | accepted | 250 2.1.5 OK a92af1059eb24-1b5d646217esm25392049c88.11 - gsmtp | 65 |
| Khatabook | Ravish Naresh | ravish@khatabook.com | yes | canonical | yes | accepted | 250 2.1.5 OK 5a478bee46e88-3875218c61esm35408118eec.4 - gsmtp | 65 |
| Meesho | Vidit Aatrey | vidit@meesho.com | yes | canonical | yes | accepted | 250 2.1.5 OK 5a478bee46e88-3875218c6a6sm34647309eec.5 - gsmtp | 65 |
| Moglix | Rahul Garg | rahul@moglix.com | yes | canonical | yes | accepted | 250 2.1.5 OK 5a478bee46e88-3875221a4a3sm33448460eec.24 - gsmtp | 65 |
| Nykaa | Falguni Nayar | falguni@nykaa.com | yes | canonical | yes | accepted | 250 2.1.5 OK 5a478bee46e88-3875224895asm33647825eec.27 - gsmtp | 65 |
| OYO | Ritesh Agarwal | ritesh@oyorooms.com | yes | canonical | yes | accepted | 250 2.1.5 OK 5a478bee46e88-387521e5c89sm56480878eec.18 - gsmtp | 65 |
| OfBusiness | Asish Mohapatra | asish@ofbusiness.com | yes | canonical | yes | accepted | 250 2.1.5 OK a92af1059eb24-1b5d6455949sm28300882c88.9 - gsmtp | 65 |
| OkCredit | Harsh Pokharna | harsh@okcredit.in | yes | canonical | yes | accepted | 250 2.1.5 OK 5a478bee46e88-3875224312fsm34316651eec.26 - gsmtp | 65 |
| Ola | Bhavish Aggarwal | bhavish@olaelectric.com | yes | canonical | yes | accepted | 250 2.1.5 OK a92af1059eb24-1b5d642de41sm25958876c88.3 - gsmtp | 65 |
| OneCard | Anurag Sinha | anurag@onecard.in | yes | canonical | yes | accepted | 250 2.1.5 OK 5a478bee46e88-3875224312fsm34318076eec.26 - gsmtp | 65 |
| Paytm | Vijay Shekhar Sharma | vijay@paytm.com | yes | canonical | yes | accepted | 250 2.1.5 OK 5a478bee46e88-38751f0f658sm38591445eec.0 - gsmtp | 65 |
| PhonePe | Sameer Nigam | sameer@phonepe.com | yes | canonical | yes | accepted | 250 2.1.5 OK 5a478bee46e88-387521bb368sm52215500eec.10 - gsmtp | 65 |
| PhysicsWallah | Alakh Pandey | alakh@pw.live | yes | canonical | yes | accepted | 250 2.1.5 OK 5a478bee46e88-38752204591sm39420284eec.21 - gsmtp | 65 |
| PolicyBazaar | Yashish Dahiya | yashish@policybazaar.com | yes | canonical | yes | accepted | 250 2.1.5 OK 5a478bee46e88-38751f0f658sm38593822eec.0 - gsmtp | 65 |
| Postman | Abhinav Asthana | abhinav@postman.com | yes | canonical | yes | accepted | 250 2.1.5 OK 5a478bee46e88-3875221a4a3sm33457325eec.24 - gsmtp | 65 |
| Razorpay | Harshil Mathur | harshil@razorpay.com | yes | canonical | yes | accepted | 250 2.1.5 OK 5a478bee46e88-387521e1c55sm30708432eec.16 - gsmtp | 65 |
| Slice | Rajan Bajaj | rajan@sliceit.com | yes | canonical | yes | accepted | 250 2.1.5 OK 5a478bee46e88-3875218c6a6sm34658476eec.5 - gsmtp | 65 |
| Smallcase | Vasanth Kamath | vasanth@smallcase.com | yes | canonical | yes | accepted | 250 2.1.5 OK a92af1059eb24-1b5d64706d3sm28089317c88.13 - gsmtp | 65 |
| Swiggy | Sriharsha Majety | sriharsha@swiggy.com | yes | canonical | yes | accepted | 250 2.1.5 OK a92af1059eb24-1b5d642f101sm29345840c88.5 - gsmtp | 65 |
| Treasure | Karan Batra | karan@treasure.financial | yes | canonical | yes | accepted | 250 2.1.5 OK a92af1059eb24-1b5d6455949sm28308158c88.9 - gsmtp | 65 |
| Unacademy | Gaurav Munjal | gaurav@unacademy.com | yes | canonical | yes | accepted | 250 2.1.5 OK 5a478bee46e88-38751f0f658sm38599415eec.0 - gsmtp | 65 |
| Uni | Nitin Gupta | nitin@uni.cards | yes | canonical | yes | accepted | 250 2.1.5 OK 5a478bee46e88-3875218c6a6sm34662419eec.5 - gsmtp | 65 |
| Vyapar | Shubham Agrawal | shubham@vyapar.com | yes | canonical | yes | accepted | 250 2.1.5 OK 5a478bee46e88-3875207adecsm37509323eec.3 - gsmtp | 65 |
| Zepto | Aadit Palicha | aadit@zepto.co.in | no | canonical | yes | accepted | 250 2.1.5 OK a92af1059eb24-1b5d6480265sm29818833c88.14 - gsmtp | 50 |
| Zerodha | Nithin Kamath | nithin@zerodha.com | yes | canonical | yes | accepted | 250 2.1.5 OK a92af1059eb24-1b5d6455949sm28311023c88.9 - gsmtp | 65 |
| Zoho | Sridhar Vembu | sridhar@zoho.com | yes | canonical | yes | accepted | 250 2.1.5 OK a92af1059eb24-1b5d646217esm25404756c88.11 - gsmtp | 60 |
| Zomato | Deepinder Goyal | deepinder@zomato.com | yes | canonical | yes | accepted | 250 2.1.5 OK 5a478bee46e88-387521c17a3sm37351992eec.11 - gsmtp | 65 |
