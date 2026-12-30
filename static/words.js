/* Everyday English wordlist ordered roughly by frequency for glide typing. */
(function (root) {
  "use strict";

  const WORDS = (
    "the be to of and a in that have it for not on with he as you do at this but his by from they " +
    "we say her she or an will my one all would there their what so up out if about who get which " +
    "go me when make can like time no just him know take people into year your good some could them " +
    "see other than then now look only come its over think also back after use two how our work " +
    "first well way even new want because any these give day most us is are was were been being " +
    "am has had did does done doing made going got went gone came coming saw seen said told " +
    "asked felt left put kept brought thought found heard knew meant paid ran sat stood wrote " +
    "read speak spoke spoken buy bought sell sold build built send sent spend spent break broke " +
    "choose chose drive drove eat ate fall fell fly flew forget forgot get gotten grow grew " +
    "hide hid hold held lose lost meet met pay rise rose run set show showed shown sing sang " +
    "sleep slept swim swam teach taught throw threw understand wear wore win won write written " +
    "very much many more less most few little big small large long short high low old young " +
    "right wrong true false real free full empty open close start stop play pause next last " +
    "same different early late fast slow hard easy soft loud quiet clean dirty hot cold warm " +
    "cool dark light bright black white red blue green yellow orange purple pink brown gray " +
    "happy sad angry tired sick well fine nice great best better worse worst bad sure ready " +
    "able busy calm clear close common dead deep dry due fair far fine flat glad gone great " +
    "half happy heavy huge kind main mean near neat next nice only own past poor pure quick " +
    "rare rich safe sharp simple single slow smooth sorry strong sweet thick thin tight tiny " +
    "top tough ugly warm weak weird whole wide wild wise young zero " +
    "here there where why when how what who whom whose which whatever whenever wherever " +
    "always never often sometimes usually already still yet again ever soon later today " +
    "tomorrow yesterday tonight morning afternoon evening night week month year hour minute " +
    "second moment wait pause stop continue begin finish end before after during since until " +
    "while though although because unless whether either neither both each every another " +
    "such own same enough quite rather pretty really actually almost probably maybe perhaps " +
    "please thanks thank sorry welcome hello hey hi bye goodbye yes yeah yep nope okay ok " +
    "sure course right exactly totally definitely absolutely cool awesome nice great sweet " +
    "man woman men women boy girl child children kid kids baby friend friends family home " +
    "house room door window wall floor table chair bed desk office school class city town " +
    "country world place area side part point line word text name number code file folder " +
    "page screen button key keyboard mouse pad tablet tab phone laptop computer system app " +
    "apps web site link url email mail chat call video photo photos image images picture " +
    "music audio sound voice volume media play song movie film game games book paper note " +
    "notes list plan idea question answer problem issue error bug fix help test check " +
    "change update save load copy cut paste undo redo delete remove add edit move drag " +
    "click tap swipe scroll type enter space shift tab control alt escape home end insert " +
    "print lock unlock connect paired pair wifi bluetooth usb cable port power battery charge " +
    "server client local host network address speed lag fast slow ping data info state mode " +
    "view menu bar panel tool tools settings config option options theme color font size " +
    "width height top bottom left right center middle front back inside outside between under " +
    "above below around across through toward against among without within along behind " +
    "beyond near next off onto upon away down " +
    "love like hate hope wish need want prefer enjoy miss care mind feel seem appear become " +
    "remain stay keep leave live die born kill hurt save protect share join follow lead " +
    "watch listen hear smell taste touch push pull lift drop pick throw catch kick hit beat " +
    "turn jump climb walk step stand sit lie rest wake sleep dream laugh smile cry shout " +
    "talk call tell explain describe discuss agree disagree accept refuse allow deny decide " +
    "choose plan try attempt start launch create design develop write draw paint print build " +
    "install setup download upload stream import export search find browse explore check " +
    "verify confirm review study learn teach practice remember forget imagine believe trust " +
    "doubt worry expect wonder happen occur exist matter count measure compare match sort " +
    "filter group split merge press release hold switch toggle enable disable reset clear " +
    "refresh reload restart shutdown sign login logout register account profile password pin " +
    "token key secret privacy security safe risk " +
    "zero one two three four five six seven eight nine ten eleven twelve twenty thirty forty " +
    "fifty hundred thousand million " +
    "water food coffee tea milk bread rice fruit apple banana orange meat fish egg sugar salt " +
    "breakfast lunch dinner kitchen restaurant shop store market mall bank money price cost " +
    "cash card bill pay paid buy sell order ship delivery package box bag clothes shirt " +
    "pants shoes hat coat watch ring glass cup plate knife fork spoon phone camera speaker " +
    "headphone charger adapter cable battery " +
    "car bus train bike bicycle road street traffic map trip travel flight airport hotel " +
    "station ticket beach park garden river lake sea ocean mountain forest tree flower grass " +
    "sun moon star sky cloud rain wind snow storm fire earth ice stone sand air weather " +
    "body head face eye eyes ear ears nose mouth tooth teeth hand hands arm arms leg legs " +
    "foot feet heart brain blood skin hair health doctor hospital medicine pain sleep rest " +
    "dog cat bird horse cow bear lion tiger fish snake " +
    "monday tuesday wednesday thursday friday saturday sunday january february march april " +
    "may june july august september october november december spring summer autumn winter " +
    "morning noon night midnight today tonight tomorrow yesterday " +
    "python javascript html css json svg png pdf zip txt doc xls ppt git github node " +
    "chrome safari android ios linux macos windows server port host local remote proxy " +
    "script batch terminal shell command prompt folder path file size bytes mb kb gb " +
    "backup sync cloud drive photo video audio clip clipboard upload download scan qr " +
    "screen display monitor keyboard trackpad numpad shortcut hotkey macro emoji sticker " +
    "message reply forward send sent draft inbox spam trash archive notification alert " +
    "alarm timer clock calendar event meeting call zoom voice chat contact group channel " +
    "account user admin guest owner member team project task goal step note memo reminder " +
    "report summary status progress result error warning debug log crash freeze slow " +
    "about above across acting action active actual adding address adjust admin adult " +
    "advice affect afford afraid agency agenda agent agree ahead aim airline album alert " +
    "alive allow almost alone along already also alter always amount analyze angle animal " +
    "annual answer anyway apart appeal appear apple apply area argue arise armed around " +
    "arrange arrive artist aside asleep aspect assess asset assign assist assume attack " +
    "attend author avoid awake award aware away awful baby background balance ball band " +
    "bank base basic basis beach bear beat beauty become before begin behalf behave behind " +
    "belief belong below bench benefit beside besides better between beyond bike bill " +
    "billion bird birth bit bite black blade blame blank blind block blood blow blue board " +
    "boat body bomb bond bone bonus book boom boot border boring born borrow boss both " +
    "bother bottle bottom bound bowl brain branch brand brave bread break breast breath " +
    "brick bridge brief bright bring broad broken brother brown brush budget build building " +
    "bullet bunch burden burn burst bury bus business busy butter button buyer cabin cable " +
    "cake camera camp campaign campus cancel cancer candle candy cannot capable capacity " +
    "capital captain capture carbon card care career careful carpet carry case cash cast " +
    "catch cause ceiling cell center central century certain chain chair challenge chamber " +
    "chance change channel chapter charge charity chart chase cheap check cheek cheese " +
    "chest chicken chief child choice choose church circle citizen claim classic clean " +
    "clear client climb clinic clock close closer cloth cloud club coach coast coat coffee " +
    "coin cold collapse collar collect college colony color column combine comfort command " +
    "comment commit common company compare compete complain complete complex concept concern " +
    "concert conduct confirm conflict confuse connect consent consider consist constant " +
    "contact contain content contest context contract control convert cook cookie cool " +
    "corner correct cost cotton couch could council count counter country county couple " +
    "courage course court cousin cover crack craft crash crazy cream create credit crew " +
    "crime crisis critic crop cross crowd crucial cruel cruise crush cry culture cup " +
    "curious current curtain curve custom cycle dad daily damage dance danger dare dark " +
    "data date daughter dawn dead deal dealer dear death debate debt decade decide deck " +
    "decline deep deeply defeat defend define degree delay deliver demand deny depend " +
    "deploy depth deputy derive desert design desire desk detail detect device devote " +
    "dialog diet differ digit dining dinner direct dirt dirty disagree discard discover " +
    "discuss disease dish disk dismiss display distance divide divorce doctor document " +
    "dollar domain donate double doubt dozen draft drag drama draw drawer dream dress " +
    "drink drive driver drop drug dry due dull dump during dust duty eager early earn " +
    "earth ease easily east easy echo edge edit editor effect effort egg eight either " +
    "elbow elder elect element else email emerge emotion empty enable ending enemy energy " +
    "engage engine enjoy enough ensure enter entire entry equal equip era error escape " +
    "essay estate even event ever every exact exam exceed except excuse exist expand " +
    "expect expert expire export expose extend extra fabric face fact factor fail fair " +
    "faith fall false fame family famous fan fancy farm fast fat fate father fault favor " +
    "fear feature fee feed feel fellow female fence fever fiber fiction field fifth fifty " +
    "fight figure fill film final finally finance find fine finger finish firm first fish " +
    "fit five fixed flag flame flash flat flavor fleet flesh flight flip float flood floor " +
    "flour flow flower fluid focus fog fold folk follow food fool foot football force " +
    "forest forever forget forgive fork form formal format former forth fortune forum " +
    "found frame free freeze fresh friend front frost fruit fuel full fully fun function " +
    "fund funny future gain gap garage garden garlic gas gate gather gear gender general " +
    "gentle genuine get ghost giant gift girl glad glance glass globe glory glove glow " +
    "glue goal goat gold golden golf good grab grace grade grain grand grant grape graph " +
    "grasp grass grave gray great greed green greet grief grip grocery gross ground group " +
    "grow growth guard guess guest guide guilt guilty guitar habit hair half hall hand " +
    "handle hang happen happy harbor hard hardly harm harvest hat hate have head health " +
    "hear heart heat heaven heavy heel height hello help helpful hence hero hidden hide " +
    "high highly hill hint hire history hobby hold hole holiday hollow holy home honest " +
    "honey honor hook hope horn horror horse host hotel hour house huge human humor " +
    "hunger hungry hunt hurry hurt husband icon idea ideal idle ignore ill image imagine " +
    "impact import impose improve include income indeed index indoor infant inform injury " +
    "inner input insect insert inside insist inspect install instant instead intact " +
    "intend intent invest invite iron island issue item jacket jar jaw jazz jeans jelly " +
    "jewel job join joint joke journal journey joy judge juice jump jungle junior jury " +
    "just justice keen keep kettle key kick kid kill kind king kiss kitchen knee knife " +
    "knock know label labor lack ladder lady lake lamp land lane language laptop large " +
    "last late lately later laugh launch law lawn lawyer layer lazy lead leader leaf " +
    "league lean learn least leather leave lecture left legacy legal legend lemon lend " +
    "length lens less lesson letter level liar liberty library license lid life lift light " +
    "likely limb limit line link lion lip liquid listen little live lively load loan " +
    "lobby local locate lock lodge logic lonely long look loop loose lord lose loss lost " +
    "lot loud lounge love lovely lover low lower loyal luck lucky luggage lump lunch lung " +
    "luxury machine mad magic magnet mail main mainly major make maker male mall manage " +
    "manner manual map marble march margin mark market marry mask mass master match mate " +
    "matter mature max maybe mayor meal mean meant meat medal media medium meet melody " +
    "melt member memory mental menu mercy merely merge merit mess metal meter method " +
    "middle might mild mile milk mill million mind mine miner minor minute mirror miss " +
    "mobile model modern modest modify module moment money monkey month mood moon moral " +
    "more morning mostly mother motion motor mount mouse mouth move movie much mud mug " +
    "murder muscle museum music mutual myself mystery myth nail naive naked name narrow " +
    "nation native nature near nearby nearly neat neck need needle negative neighbor " +
    "nerve nest net network never newly next nice night nine noble nobody nod noise noisy " +
    "none noon norm normal north nose note notice notify novel now nowhere nuclear number " +
    "nurse nut obey object obtain obvious occupy occur ocean odd odor offend offer office " +
    "often oil okay old olive omit once onion online only onto open opera opinion oppose " +
    "option orange orbit order organ orient origin other ought ounce outcome outdoor " +
    "outer outfit outlet output outside oval oven over overall owe owl own owner oxygen " +
    "pack pad page paid pain paint pair palace pale palm pan panel panic pants paper " +
    "parent park part partly party pass past pasta paste patch path pause pave pay peace " +
    "peach peak pear pearl pedal peek peel pen pencil penny people pepper per percent " +
    "perfect perform perhaps period permit person pet phase phone photo phrase piano pick " +
    "picnic piece pier pig pile pill pilot pin pine pink pipe pitch pizza place plain " +
    "plan plane planet plant plate play player plaza please pledge plenty plot plug plus " +
    "pocket poem poet point poison polar pole police policy polish polite pond pool poor " +
    "pop popular porch pork port portal pose post pot potato pound pour powder power " +
    "praise pray prefer prefix press pretty price pride priest prime prince print prior " +
    "prison prize profit prompt proof proper proud prove public pull pulse pump punch " +
    "pupil puppy pure purple purpose purse push put puzzle quality queen quest quick " +
    "quiet quilt quit quite quote rabbit race rack radar radio radius rail rain raise " +
    "rake rally ranch random range rank rapid rare rate rather ratio raw reach react " +
    "read reader ready real really realm reason rebel recall recent recipe record " +
    "recover recycle reduce refer refine reform refuse regain regard region regret " +
    "regular reject relate relax relay relief rely remain remark remedy remind remote " +
    "remove render renew rent repair repeat reply report rescue reset reside resist " +
    "resort rest result resume retail retain retire return reveal review revise reward " +
    "rhythm ribbon rice rich ride ridge rifle right rigid ring riot ripe rise risk rival " +
    "river road roar roast robe robot robust rock rocket rod role roll roof room root " +
    "rope rose rotate rough round route royal rubber rude rug ruin rule ruler rumor run " +
    "rural rush rust sacred sad saddle safe safely safety sail sailor salad salary sale " +
    "salmon salt salute same sample sand sauce save savings scale scan scare scarf scene " +
    "scent school scope score scout scrap screen script scroll sea seal search season " +
    "seat second secret sector secure see seed seek seem segment seize select self sell " +
    "seller senate send senior sense sensor sent series serve server set settle setup " +
    "seven severe shade shadow shaft shake shall shame shape share shark sharp shave " +
    "sheet shelf shell shelter shield shift shine ship shirt shock shoe shoot shop shore " +
    "short shot should shout shove show shower shrink shut shy sick side sigh sight sign " +
    "signal silent silk silly silver simple simply since sing single sink sister sit site " +
    "six size skate sketch ski skill skin skirt skull sky slab slam slap slave sleep " +
    "sleeve slice slide slight slim slip slope slot slow slowly small smart smash smell " +
    "smile smoke smooth snack snail snake snap snow soak soap soccer social sock soda " +
    "sofa soft soil solar solid solve some someone song soon sore sorry sort soul sound " +
    "soup source south space spare spark speak spear special speed spell spend sphere " +
    "spice spider spike spill spin spine spirit split spoil spoke sponge spoon sport spot " +
    "spray spread spring spy square stable stack staff stage stain stair stake stale " +
    "stamp stand star stare start state static status stay steady steak steal steam steel " +
    "steep steer stem step stereo stick stiff still sting stir stock stomach stone stool " +
    "stop store storm story stove strain strap straw streak stream street stress stretch " +
    "strict stride strike string strip strive stroke strong struck studio study stuff " +
    "stumble style subject submit subtle subway succeed success such sudden suffer " +
    "sugar suit summer summit sun sunny super supply support suppose sure surely surf " +
    "surge survey survive suspect swallow swap swarm sway swear sweat sweep sweet swell " +
    "swift swim swing switch sword symbol sync syntax syrup system table tablet tackle " +
    "tag tail take tale talent talk tall tank tap tape target task taste tax taxi tea " +
    "teach team tear tease tech tell temper temple tenant tend tender tennis tent term " +
    "test text thank thanks that theme then theory there these they thick thief thin " +
    "thing think third this thorn those though thought thread threat three thrive throat " +
    "throne throw thumb thus tick ticket tide tidy tie tiger tight tile tilt timber time " +
    "tiny tip tire tired tissue title toast today toe toggle toilet token tomato tone " +
    "tongue tonight tool tooth top topic torch total touch tough tour toward towel tower " +
    "town toxic toy trace track trade trail train trait trap trash travel tray treat " +
    "tree trend trial tribe trick trim trip trophy truck true truly trunk trust truth " +
    "try tube tulip tumble tune tunnel turkey turn turtle tutor twelve twenty twice twin " +
    "twist type ugly umbrella unable uncle under undo unfair unfold unhappy union unique " +
    "unit unite unity unlock until unusual update upgrade upload upon upper urban urge " +
    "usage use used useful user usual utility vacant valid valley value valve vanish " +
    "vapor vary vast vault vector veggie velvet vendor verb verify verse versus very " +
    "vessel vest veteran via video view village vine vinyl violin virtue virus visit " +
    "visual vital vivid vocal voice void volt volume vote vowel voyage waist wait wake " +
    "walk wall wallet walnut wander want war warm warn warp wash wasp waste watch water " +
    "wave way weak wealth weapon wear weather web wedding week weekly weigh weight weird " +
    "welcome well west wet whale wheat wheel when where which while whip white whole " +
    "whom whose why wide width wife wild will win wind window wine wing wink winner " +
    "winter wipe wire wisdom wise wish wit witch with within without wolf woman wonder " +
    "wood wool word work worker world worry worse worst worth would wound wrap wrist " +
    "write writer wrong yard yarn yeah year yell yellow yes yet yield yogurt young your " +
    "youth zebra zero zip zone zoom " +
    // Common everyday Hinglish vocabulary (typing, typo correction, and glide)
    "kya hai hain nahi nhi haan haa acha accha bhai yaar dost sir ji namaste shukriya dhanyavaad " +
    "main mein mera meri mere hum humara tum tumhara aap aapka tera teri tere unka unki apna apni " +
    "kar karle karna karo kar raha rahi rahe raho hoga hogi honge hua hui hue tha thi the ho " +
    "abhi aaj kal parso subah shaam raat din waqt time baad pehle jab tab kab kahan kaise kyun " +
    "kisko kiska kisne kaun kuch koi sab sabhi bahut thoda zyada kam bilkul zaroor shayad " +
    "lekin magar par aur phir fir bhi to toh hi sirf bas ya warna kyunki isliye matlab " +
    "samajh samjha samjho bata batao pata dekh dekho dekha sun suno suna bol bolo bola " +
    "chalo chal chale aao aaja aana jao jana gaya gayi gaye ruko rukna lena dena dedo lelo " +
    "thik theek sahi galat mast badhiya zabardast badiya bekaar mushkil aasan zaroori jaldi " +
    "kaam ghar bahar andar upar neeche paas door saath akele jagah shehar rasta gadi " +
    "khana paani chai coffee nashta dawai neend thakan garmi sardi baarish mausam " +
    "paisa paise kharcha bill payment bhej bhejo bhejna mil milna mila mile milega phone " +
    "baat baatein problem tension chinta fikr madad help dhyaan khayal yaad bhool maafi sorry " +
    "pyar dosti family mummy papa didi bhaiya behen beta beti shaadi party khushi gussa " +
    "sakna sakta sakti sakte chahiye lagna lagta lagti laga lagi milta milti banta banti " +
    "rakho rakhna kholo kholna band chhodo chhodna pakdo btao pta smjh mjhe tujhe tumhe " +
    "unhe isse usse yahan wahan kyon kidhar idhar udhar aise waise jaise vaise " +
    // Additional Hinglish & everyday words from TrigonaMinima/HinglishNLP (stop_hinglish)
    "aadi aapne aata aati aaya aaye ab abbe abbey abe according accordingly achcha afterwards agar aisa " +
    "aisi alag allows amongst anybody anyhow anyone anything anyways anywhere ap apan apnaa apne arre ask " +
    "asking avum aya aye baar bana banae banai banao banaya banaye banayi banda bande bandi bane " +
    "bani bc became becomes becoming beforehand bheetar bhitar bht bohot bole boli bolta bolte bolti bro " +
    "btw cant causes certainly chaiye chalega chhaiye clearly com comes de dede dega degi dekhe dekhi " +
    "denge dhang di dijiye diya diyaa diye diyo dono doosra doosre downwards dude dunga dungi dusra " +
    "dusre dusri dvaara dvara dwaara dwara edu eg ek elsewhere etc everybody everyone everything everywhere ex " +
    "example followed following follows further furthermore gets getting given gives goes greetings hadd hamara hamare hamari " +
    "hamne han happens har having hereafter hereby herein hereupon hers herself himself hither hm hmm hoge " +
    "hona honaa hone hongi honi hopefully hota hotaa hote hoti howbeit however hoyenge hoyengi hu huh " +
    "humein humne hun huye huyi idk ie imo inasmuch inc inhe inhi inho inka inkaa inke " +
    "inki inn inse insofar inward ise isi iska iskaa iske iski isme isne iss issi isski " +
    "itna itne itni itno itself ityaadi ityadi ja jaa jabh jaha jahaan jahan jaisa jaisi jata " +
    "jayega jidhar jin jinhe jinhi jinho jinhone jinka jinke jinki jinn jis jise jiska jiske jiski " +
    "jisme jiss jisse jitna jitne jitni jo jyaada jyada ka kaafi kabhi kafi kaha kahaa kahaan " +
    "kahi kahin kahte kaisa kaisi kara kare karega karegi karen karenge kari karke karne karni karta " +
    "karte karti karu karun karunga karungi kaunsa kayi kch ke keeps keh kehte khud ki kin " +
    "kine kinhe kinho kinka kinke kinki kinko kinn kino kis kise kisi kiske kiski kisliye kitna " +
    "kitne kitni kitno kiya kiye known knows ko kon konsa koyi krna krne kuchch kuchh kul " +
    "kull kyaa kyu kyuki lagte le lekar lest let li liked liya liye ll lo logon " +
    "lol looking looks ltd lunga maan maana maane maani maano mai maine mana mane mani mano " +
    "mat meanwhile mightn mightnt moreover mujhe must na naa naah nahin nai namely nd ne necessary " +
    "needs nevertheless non noone nor normally nothing obviously oh ones others otherwise ours ourselves pe pehla " +
    "pehli phla phle phli placed poora poori provides pura puri que rahaa rakh rakha rakhe rakhen " +
    "rakhi re reasonably regarding regardless regards rehte rha rhaa rhe rhi ri sa saara saare sabse " +
    "saktaa sara sath saying says se secondly seeing seemed seeming seems selves sensible serious seriously several " +
    "si soch somebody somehow something sometime somewhat somewhere sub sup tabh tak taken tarah teen teeno " +
    "teesra teesre teesri tends th thanx thats theirs themselves thence thereafter thereby therefore therein theres thereupon " +
    "thinking tho thodi thorough thoroughly throughout thru tjhe together too took towards tried tries trying tu " +
    "tumhare tumhari um umm un unhi unho unhone unkaa unke unko unlikely unn unse unto uses " +
    "usi using uska uske usne uss ussi vaala vaale vaali vahaan vahan vahi vahin vaisa vaisi " +
    "vala vale vali various ve viz vo waala waale waali wagaira wagairah wagerah waha wahaan wahi " +
    "wahin waisa waisi wala wale wali wants whence whereafter whereas whereby wherein whereupon whoever willing wo " +
    "woh wohi yadi yah yaha yahaan yahi yahin ye yeh yehi yours yourself yourselves yup "
  ).split(/\s+/);

  // Deduplicate while preserving frequency order.
  const seen = new Set();
  const UNIQUE_WORDS = [];
  for (const w of WORDS) {
    if (w.length >= 2 && !seen.has(w)) {
      seen.add(w);
      UNIQUE_WORDS.push(w);
    }
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = UNIQUE_WORDS;
  } else {
    root.TABKEYS_WORDS = UNIQUE_WORDS;
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
