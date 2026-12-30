/**
 * The word lists behind the name reader (lib/whole-room.ts), 22 December 2026.
 *
 * All lower case and without macrons, because that is how the reader compares.
 * They are only evidence, never a gate on their own: a first name that is not
 * here still counts once the note shows it is a child, and one that is here
 * counts for nothing until somebody does something. Loaded only when there is
 * a note to read, so the page opens as fast as before.
 */
const words = (...groups: string[]) => new Set(groups.join(" ").split(/\s+/).filter(Boolean));

/** First names common among children in New Zealand and Australian services. */
export const FIRST_NAMES = words(
  // Common across both countries.
  `aaliyah aaron abbie abby abel abigail abraham ada adam addie addison adele adeline adrian agnes aidan aiden aimee alana alannah
  albert albie alby alec alex alexa alexander alexandra alexia alexis alfie alfred alice alicia alina alistair alivia allegra allie alma alyssa
  amalia amara amaya amber amelia amelie amy anastasia anaya andre andrew andy angela angelina angus anika anna annabel annabelle annalise annie
  anouk anton antonio anya apollo arabella archer archie ari aria ariana arianna ariel arlo arthur arya asha asher ashleigh ashley ashton aspen
  astrid athena atlas atticus aubrey audrey augustus aurelia aurora austin ava avery axel ayla bailey banjo barnaby bastian baxter bea beatrice beatrix
  beau beckett bella belle ben benji benjamin bentley bessie bethany bianca billie billy blake blair bobby bodhi bodie bonnie bowie boyd brady braxton brendan brianna
  briar bridget bridie brielle brody brooke brooklyn bruno bryce bryn byron caleb callan callie callum cameron camila camille cara carmen carter
  casey caspian casper cassidy cassie cecilia celeste celia charlee charles charley charli charlie charlotte chelsea chester chloe christian christopher ciara cillian claire
  clancy clara clare clementine cleo cody cohen cole colby connor conor cooper cora coco corey courtney cruz cyrus dahlia daisy dakota dallas damon daniel daniela danny dante daphne
  darcy darius dash david dawson declan delilah della demi denver dexter diana diego digby dominic dorothy douglas dulcie dylan easton ebony eddie eden edie edith edward edwin
  eleanor elena eli eliana elias elijah elina elisa elise elisha eliza elizabeth ella elle ellen ellery ellie elliot elliott ellis elodie eloise elora elsie elwood elvis ember emelia emerson
  emersyn emery emilia emilio emily emma emmanuel emmett enid enzo erik erin esme estelle esther ethan etta eva evan eve evelyn everett everly evie ezekiel ezra faye
  felicity felix fergus fern fiadh finlay finley finn finnegan fiona fletcher fleur flora florence flynn frances francesca francis frankie fraser fred freddie freddy
  frederick freya gabe gabriel gabriella gabrielle gemma genevieve george georgia georgie georgina gia gianna gigi giselle goldie grace gracie grady graham grayson greta griffin
  gus gwen hadley halle hallie hamish hana hannah hanna harley harlow harold harper harriet harrison harry harvey hattie hayden haylee hayley hazel heath hector heidi helena
  henry holden holly hudson hugh hughie hugo humphrey hunter huxley ian ida imogen ina indi indiana indie indigo ines ingrid irene iris isaac isabel isabella isabelle isaiah isla ivan
  ivy jace jack jackson jacob jada jaden jagger jai jaime jake jakob james jamie jared jarvis jasmine jason jasper jax jaxon jay jayce jayden jed jemima jenna jeremiah jeremy jess
  jesse jessica jessie jett jimmy joan joanna joe joel joey john johnny jonah jonas jonathan jonty jordan jordy jorja joseph josephine josh joshua josie judah jude julia
  julian juliet juliette june juniper justin kaia kai kaiden kaitlyn kane kara kaspar kate katherine katie kaya kayden kayla keira keiran kendall kenzie kiara kiera kieran kiki
  kimberley kingsley kingston kirra kit klara knox kobe koby kora kristian kyla kylan kyle kyra lacey lachie lachlan laila lana lane lara laura lauren lawson layla leah leia
  leila lena lennon lennox lenny leo leon leona leonard leonardo leonie leroy levi lewis lex lexi lexie liam lila lilah lilian liliana lillian lilly lily lincoln linda lionel lizzie
  liv livia lochie logan lola lorelei lorenzo lottie lou louie louis louisa louise lua luca lucas lucia lucinda lucy luella luka lukas luke lulu luna lydia lyla lyra mabel mabelle
  mack mackenzie macy maddie maddison maddox madeleine madeline madison mae maeve maggie magnolia magnus maia maisie maisy malachi malakai malcolm malia mara marcel marcus
  margaret margo margot maria mariah marianna marigold marina marlee marley marlo marlon marlow marnie marshall martha martin mary mason mathew mathilda mateo matilda matteo matthew
  matthias mattie matty maverick max maxie maxim maximus maxine maxwell maya mckenzie meadow meg megan mei mena mercy mia micah michael michaela mikayla mila milan milana miles milla
  miller millie milly milo mim mimi mina minnie mira miriam mitchell moira molly monty morgan moses murphy myla myles myra nadia nala nancy naomi natalia natalie natasha nate
  nathan nathaniel ned nellie nell nevaeh neve niamh nicholas nico nikita nikolai nina nixon noa noah noel noelle nola nora norah oakley oaklee obie octavia odette odin olive oliver olivia
  ollie olympia omar oona opal ophelia orion orla orlando orly orson oscar oskar otis otto owen paddy paisley paloma parker patrick patsy paul payton pearl peggy penelope penny percy
  persephone peter petra peyton philippa phoebe phoenix piper pippa pixie polly poppy porter posie posy presley preston primrose priscilla quentin quinn quincy rachel rafael rafferty
  raffy ralph raphael raya reagan rebecca reece reed reef reggie regina reid reina remi remy ren renee reuben rex reyna rhett rhys ria richie rihanna riley rio river robbie
  robert robin rocco roman romeo romy ronan ronin ronnie rory rosa rosalie rosanna rose roselyn rosemary rosie rowan roxy roy ruben ruby rudy rufus rumi rupert russell ruth ryan
  ryder ryker sadie sage sally salvador sam samantha samson samuel sasha saskia savannah sawyer saxon scarlet scarlett scout sean sebastian selena seraphina serena seth shane shaun shelby
  sid sidney sienna sierra silas simon simone skye skyla skylar sloane sofia sofie solomon sonia sonny sophia sophie spencer stanley stella stevie stirling sullivan summer sunny sunday sutton
  sybil sydney sylvia sylvie tabitha tahlia talia tallulah tamsin tara tasman tate tatum taylor ted teddy tess tessa thea theo theodora theodore thomas tiana tiger tilda tilly
  tim timothy tobias toby tom tommy trinity tristan tyler tyson ulysses una ursula valentina valentino vera veronica victor victoria vienna vihaan vince vincent vinnie violet vivian
  vivienne vivi wade walker wallace walter warwick wes wesley wilbur wilder wilfred will willa william willow wilma winnie winona winston winter wolf woody wren wyatt xanthe xavi xavier yara
  yasmin yasmine yvette zac zach zachariah zachary zack zahra zaid zali zane zander zara zavier zayden zayn zephyr ziggy zion zoe zoey zoya zuri`,
  // Irish, Scottish and Welsh spellings that arrive with families.
  `aoife ailbhe caoimhe cian clodagh conall cormac daithi darragh dara eabha eilidh eimear eoghan eoin euan ewan fionn fionnuala gethin grainne mairi muireann oisin oran padraig
  rhona roisin ruaridh ruairi sadhbh saoirse senan sinead siobhan tadhg cerys carys seren`,
  // Maori.
  `ahorangi aio aihe ahurei aitu amaia amiria amokura anahera anaru anihera anipatene aniwa aniwaniwa aorangi aotea aperahama ariki aroha arohanui atamarie atarangi atareta ataahua atawhai awa
  awatea awhina emere eraia erana erena eruera eru haami haimona hakopa hamiora hanita haora hariata hariwira harawira haukapuanui haumi heemi heeni hemi hemaima henare hera heremaia heta hiria hinauri hine hineata hinekura hinemihi
  hinemoa hinemoana hinerangi hineraukura hinetitama hirini hiriwa hoani hoana hohaia hohepa hone honey horiana horomona huatahi hunaara huia huirangi ihaia ihaka ihipera irihapeti iritana iwi kahawai kahu kahui kahukura kahurangi kairangi
  kaea kaeo kararaina karaitiana karena kataraina kauri kawiti kea kereama kereana kereru kimiora kingi kiri kiriana kirihau kiritapu kiwa koa kohanga kohu koru kotahi kotare kotuku kowhai kupe kura kuini mahaki mahina
  mahinarangi mahuika mahuta maiangi maihi maiora makaira makere makareta maka mana manaaki manahi manaia manawa manawanui manu marama marara maraea marata mare matariki mataio matiu matene matai maui
  mauri merania mere mereana mereaira mereama merekara meretiana mihi mihiata mihiroa mihirangi mikaere mikaera miria miriama miro moana moanaroa mokena morehu moerangi ngaio ngahuia ngaire ngaru ngarangi ngareta nikau nikora
  niwa niwareka nohorua omaka paora paikea pania para pare paratene parekura parehuia patariki pera pere peta petera petina pikiora pine piripi pipi piri pita pohutukawa pono pounamu puawai puhi rahera rakaia
  raharuhi rama rangi rangiahua rangiatea rangihuia rangimarie rangimaria rangiora rapata raniera rata ratana ratu raukura raukawa raumati raureti rawinia rawiri rawhiti reremoana rereata rereahu rewi rihari rimu rina ripeka riripeti rongo rongomai
  rongomaiwhenua ropata roimata rua ruahine ruaumoko ruia ruihi ruiha ruru taika tahu tahuna taiaha taiao tainui tairongo taimana tamahou tama tamaiti tamati tamatea tamihana tamumu taane tane tangaroa tangiwai taniko tararua taraia
  tawera tawhai tawhaki tawhiri tawhirimatea teina tia tiaki tiare tihema tikanga timoti tinirau tipene toa tohu toiora tu tuakana tui tuhi tumanako tumatauenga tumai turanga turei turoa tutanekai uenuku uru waiana waiata waimarama waimarie waimaria
  waiora waipounamu wairata wairere wairua waitaiki waka whai whaiora whakaari wharepapa whatu whetu whetumarama whina whiria whiro wi wiki wikitoria wini winiata wiremu witana`,
  // Samoan, Tongan, Cook Islands, Niuean, Tokelauan and Fijian.
  `ailani akanesi akosita alapati alofa alisi amanaki ana anetelea ane apakuki api apolosi asenaca asofa atonio atunaisa aumua epenesa epeli eseta eseese etuate etevise eti faamanu faafetai
  faith falaniko faleolo fane fetu fetuao fetia fiafia filipo filimone finau fina fuifui galu ilaisaane ilisapeci inoke ioana ioane iosefo iosua isaia isikeli isileli iva iakopo jone josefa kaati kalesita kalolaine kasalaina kelera kisione koli kolotita laei laisa
  lani lanuola lasalo lata latu lavinia leilani leiloa leota lesieli lili litia lolohea lopeti lose losa losaline loseli losena lote luana lupe luseane lusia lusiana maata maama maika mafi mafoe maikeli malaefono malaeimi malae manase manuia manutai
  masina matagi matalena mataele matelita mele melaia melesiu mereoni mereseini merewalesi metusela misilei moala moe moelagi mosese muli nafanua naite nanise nasoni ngatokorua niko nive ofa ofaloto olioni oliana paea panapa paula pauliasi peleti pele penina
  peni penisimani petelo poe pola pulotu pua saane saia salamasina salome salote samisoni samiuela samoa samu sanele sefa sefina sefo seini sela selai selu semi semisi seru sesilia siale siaosi siliva silia sina sione sioeli siona siosaia siope sitiveni siua siueni
  soane solomone sosefo sose sulieti sulu tagaloa taito tala talaofa talei taniela tasi taufa tausala tavita telesia tere teuila teuira tevai tevita tiueti toma tomasi tupou tuilagi uili uluaki unaloto vaea vai vaine vaimoana vani vasa vasiti
  vea vika vikatolia viliami vilimoni viniana waisale waisake`,
  // Indian, Nepali, Sri Lankan, Pakistani and Bangladeshi.
  `aadhya aadi aaditya aadya aahana aaliya aanya aarav aarna aarush aarya aaryan aashvi aayan aayush abeer abhinav aditi aditya adira advait advik agastya ahaan aisha akash akshara akshay alisha amaira amar amay amrit amrita anahita ananya anay
  angad anisha anjali ansh anushka anvi aradhya arham arjun armaan arnav arun aryan ashar ashna atharv avani aveer avneet avni avyaan ayaan ayaana ayana ayansh ayesha ayush barkat bhavya bhuvan charvi daksh darsh deepa dev devansh dhairya dhriti dhruv
  dhyan diya divya eknoor ekam eshaan eshan eshani fateh gauri gurbaaz gurleen gurnoor gursimran hargun harini harleen harman harnoor harsh harshil hasini hriday ira isha ishaan ishani ishika ishita ishvi ivaan jairaj jasleen jasmeet jaspreet jasraj jia jiya
  kabir kashvi kavin kavya khushi kiaan kiran kritika krish krisha krishiv krishna laksh lakshmi lavanya mahir manan manav manpreet meera mehak mehar mihir mishka naina naira navjot navya neel neha nidhi nihaal nikhil nirvaan nisha nitara nitya ojas pahal pari parth
  pihu pranav pranavi pranay prabhnoor prisha priya raghav rahul raj rajveer reeva rehaan reyansh rhea riaan ridhi rishaan rishi riya rohan rohit rudra ruhaan ruhi saanvi sahana sahib sahil saira samaira samar samarth sameer sanaya sanjana sanvi sara sarthak
  shanaya shaurya shivani shivansh shlok shreya shriya siddharth simran sneha suhana suhani tanish tanishka tanvi tarun trisha umar vaani vaibhav vanya ved veda veer vidhi vikram viraj virat vivaan yash yashika yuvaan yuvraj`,
  // Chinese, Japanese, Korean, Vietnamese, Thai, Filipino, Indonesian and Malay.
  `akari akira anh aoi asahi baolin bao binh chenxi daichi dohyun duc eunwoo haeun hajun hao haoran haoyu haru haruki haruto hayoon hieu himari hina hinata hiroto hoang huy ichika jiahao jiahui jiaqi jiaxin jiaxuan jiayi jiho jihoon jingyi jiwoo jiyoon jiyu jun junhao junseo
  junyi kaito kenji kenta khang khanh khoa koharu lan leilei lihua linh ling lingling meihui meilin meiling mingyu minh minho minjun minato minseo mio nanami naoki ngoc nhi nuo phuc phuong quynh riko riku rin ruoxi ryo sakura seojun seoyeon seoyun shiyu shu sicheng siwoo sooah sora subin
  taiga takumi thao thanh thuy tianyi tianyu trang trung tuan tuyet vy weiwei xiao xiaoming xinyi xinyue xuan xuanyi yan yang yichen yifan yihan ying yiran yitong yixuan yoona yoshi yua yuchen yue yuhan yui yuki yuma yuna yuto yutong yuxi yuxin yuxuan zhihan zhiyuan zihan zihao zimo ziqi zirui zixi
  zixuan ziyang ziyi ziyu li lin wei jing ming hui jie xin yi bo tao jin althea angelo bayani dalisay jericho jomar ligaya marisol rafi rizal adinda aisyah alya amirah budi danish dewi farrel hafiz intan iskandar kirana nabila nurul putri rizky siti`,
  // Arabic, Persian, Turkish, Afghan, Somali, Ethiopian and other African names.
  `abdi abdul abdullah abdulrahman abebe adan adnan ahmad ahmed ahmet aidin alaa ali amal amani amare amin amina amir amira ammar anas anesu anisa arash arman arwa aseel ashraf asma aya ayah ayan ayman ayo ayub aziz azra bahar basma behrouz bilal chidi chika chioma
  dalal dalia damilola daniyal darya dawit deniz ebrahim ela elif eman emeka emir emre fadi farah farhan farid faris fatima fatimah fatma feven habib habiba hafsa hala halima hamid hamza haneen hani harith haroon haris hasan hassan hayat hiba hodan huda hussain hussein iman ibrahim idris ife ikram imran inaya
  isra ismail ismael jamal jamila jana jannah jawad kamal kareem karim kasra khadija khaled khalid kian kofi kwame laith lamar layan laya layth leen leyla lina luay lulwa mahdi mahmoud mahsa makena malak malek malik manar marwan maryam mariam maysa mehmet milad mirza mohamad mohamed mohammad mohammed
  mona muhammad muna musa mustafa nabil nadir nahla najma nasir nasra navid nazanin negin ngozi nia nima noor nour nura nyah nyasha obinna ola olu osama osman parisa rabia raghad rahma rami rana rania rawan rayan rayyan reem rehana reza rima roya rufaro rumaysa saad saba sabrina sadia safa safiya saif salah salim salma sama
  samer sami samir samira samiya sana sanaa shadi shahd shirin sidra soraya suhaib sulaiman sumaya tadiwa taha tamim tariq tariro tasnim tatenda temi tendai thabo themba tinashe usman wael yahya yaqub yasin yasir yasmeen yassin younes yousef youssef yunus yusuf zainab zakaria zakariya zayd zaynab zeinab zeynep zola`,
  // European and Latin American.
  `agata agnieszka alba alejandra alejandro aleksander aleksandra alessandra alessandro alessia alexandre ambre anais anastasija anders andrei aniela anneke annelie antoine antoni arnaud bartosz beatriz benedikt bjorn blanka bogdan bram camilo carla carlos carlotta carmela carolina catalina catarina chiara claudia clemens
  clement constantin daan daniil dario davide dimitri dominik eduardo emiliano emil emile enrique esteban etienne evangelia fabian fabio federico felipe felippa femke fernanda fernando filip filippa filippo floris francesco francisco franco frederik frida gael gaspard gaia giacomo giada gianluca gioia giorgia giorgio giovanna
  giovanni giulia giulio gonzalo guilherme gustav gustavo hanne hendrik henrik hedda igor ilse irina isadora ivana jakub jan janek janneke javier jean jelena joao joaquin johan johanna joris jose juan juliana julieta julien jurgen kacper karin karolina katarina katerina katja katya kazimir klaus konstantin
  kristina lars lasse lea leandro leopold lieke linnea lorena lotte luan luciana luciano lucie ludovico ludwig luis luisa luiz lukasz madalena maite maja maks maksim manon manuel manuela marek margarida margaux mariana marie marieke marit marta martina mateus mathilde mathis matias mats matthijs mauricio maxime mikhail milena milos
  miguel mirela misha nadja natalija nicola nicolas nils noemi noemie nuno olaf oksana oleg olena olga oliwia pablo paola paolo pascal paulina paulo pavel pedro pepe pia pieter piotr polina rafaela ramon rasmus raul remco renata ricardo rosalia roos samara santiago santino sander sanne sergei sergio signe sigrid silvia simona
  sofija soren stefan stefania stijn svea svetlana tamara tatiana teodor teresa thiago thijs tiago tijn tomas tomasz tove valeria valentin vasilis vicente viktor viktoria viola vito vladimir willem wouter yannick yulia yuri zofia zoja zlata`,
);

/**
 * Names that open a sentence as an ordinary word ("Will need to follow up",
 * "Grace was said", "Kai was shared", "Tui landed on the fence"). They need a
 * person's verb after them, or a clear place as somebody.
 */
export const WORD_NAMES = words(
  `will grace may rose daisy hope faith joy summer autumn winter april june august art mark bill miles drew chase king prince bear fox wolf tiger clay cliff lane grant guy pat rob nick sue
  ray don dot kit sunny sandy rocky rusty stormy misty penny cherry olive apple honey ginger sage basil rosemary ash fern robin river sky ocean reef storm star harmony melody cadence dawn eve patience mercy
  charity trinity justice sunday opal coral scarlet indigo pearl dash reed heath meadow teddy woody buzz cookie piper scout major noble royal blue paris london sydney nelson victoria adelaide florence georgia
  chelsea jordan brooklyn austin dallas denver lincoln vienna savannah milan rio samoa asia india
  kai aroha mana manaaki mihi waiata waka wairua tui kea huia ruru manu moana kauri rimu rata kowhai miro pohutukawa pounamu koru kohanga matariki raumati marama whetu rangi tane iwi awa kura angel pixie pono tohu taiaha taiao tikanga
  atawhai kotuku kotare kereru pipi pua lua lani toa maka hau moe pita jun yang yan lan an`,
);

/** Plain words in a note typed all in lower case, so there they are not taken for a child the account does not have. */
export const RISKY_IN_LOWER_CASE = words(
  `max ivy ruby lily poppy holly hazel willow iris violet jasmine jade amber fern juniper jack archer hunter mason cooper carter parker walker porter miller sawyer tiger posy primrose marigold magnolia clementine ember
  eden nova luna angel victor noa koa kahu rua tau scout dash king prince reef reed wade lane banjo pixie teddy fox bear wolf paddy sunny goldie summer winter sunday star storm hero honey lark wren robin`,
);

/** Characters, and names that are characters as often as children: any sign of a costume, a book or a screen and they are left out. */
export const CHARACTER_NAMES = words(
  `elsa anna moana maui thomas percy james chase skye marshall rocky zuma rubble ryder bingo bluey belle ariel jasmine aurora tiana merida mulan dora diego simon emma lachy woody buzz jessie george max ruby wally harry spot
  maisy olaf sven barbie ken bob wendy sam noddy postman pat gerald piggie clifford arthur matilda alice peter charlie willy mog madeline eloise pippi`,
);

/** Never a child: characters, brands, shops, languages, curriculum words, festivals and places. */
export const NEVER_NAMES = words(
  `lego duplo mobilo magnatile magnatiles playdoh crayola kmart bunnings countdown woolworths coles aldi spotlight officeworks warehouse velcro sellotape blutack ikea youtube netflix spotify google facebook instagram zoom
  bluey bingo bandit chilli peppa spiderman batman superman supergirl batgirl hulk ironman pikachu pokemon minecraft roblox paddington gruffalo elmo grover totoro minion minions simba nemo dory olaf rapunzel cinderella mickey
  goofy pooh eeyore tigger piglet barbie shrek yoda vader darth godzilla dumbo bambi pinocchio goldilocks gretel hansel rudolph snowman santa blippi cocomelon wiggles teletubbies numberblocks octonauts transformers
  matariki diwali easter christmas ramadan eid hanukkah halloween anzac waitangi pasifika naidoc holi vaisakhi lunar
  english maori samoan tongan hindi mandarin cantonese french spanish german italian japanese korean arabic punjabi tagalog greek auslan
  auckland wellington christchurch hamilton tauranga dunedin napier hastings rotorua whangarei invercargill queenstown timaru gisborne taupo otautahi tamaki aotearoa zealand australia melbourne brisbane perth hobart darwin canberra
  queensland tasmania england ireland scotland china tonga fiji japan korea philippines pakistan nepal vietnam africa europe america
  whariki eylf veyldf qklg nqs ero acecqa tapasa kowhiti whakapae belonging contribution communication exploration wellbeing outcome outcomes principle principles practice identity community`,
);

/** Words that open a sentence, or carry a capital, and are never a child's name. */
export const COMMON_CAPITALS = words(
  `a an the this that these those there here he she it they we you i his her hers him them their theirs our ours my mine your yours its me us who whom whose which what when where why how
  and but or so because if as at by for from in into of off on onto out over under up down with without within about above across after again against along also although always among another any anybody anyone anything around away
  back be been before behind being below beside besides between both came can come could did do does doing done during each either else enough even ever every everybody everyone everything few first got had has have having
  inside instead is just last later least less let lets like lots made make many maybe meanwhile might more most much must near nearly neither never new next no nobody none nor not nothing now often old once one two three four five six seven eight nine ten only other others outside
  own part perhaps please plus quite rather really right same saw second seen several shall should since some somebody someone something sometimes soon still such sure than then third through till today together tomorrow tonight too towards until upon use used very was well went were while whole will
  would yes yesterday yet morning afternoon evening night midday noon lunch lunchtime snack kai karakia mat sleep nap hometime home drop pickup arrival routine transition weather sunny rainy windy cloudy wet hot cold warm
  monday tuesday wednesday thursday friday saturday sunday mon tue tues wed weds thu thur thurs fri sat sun january february march april may june july august september october november december jan feb mar apr jun jul aug sep sept oct nov dec
  baby babies bub bubs child children toddler toddlers infant infants kid kids boy boys girl girls preschooler preschoolers tamariki tamaiti pepi mokopuna moko group groups friend friends peer peers class team twins sibling siblings
  teacher teachers educator educators kaiako kaiawhina kaimahi reliever relievers staff manager director adult adults parent parents family families whanau visitor visitors grandparent grandparents mum mums mom dad dads nana nan nanna koro kuia aunty auntie uncle granny grandma grandpa poppa sister brother cousin
  firefighter firefighters police ambulance doctor nurse dentist vet librarian builder driver postie farmer
  water sand sandpit paint painting playdough dough glue clay mud wind snow rain ice grass leaves flowers bubbles blocks block music dance dancing singing song songs waiata book books story stories reading puzzle puzzles games game drawing collage carpentry baking cooking gardening
  milk fruit apple apples bread sandwiches cake truck trucks digger diggers train trains car cars bus bike bikes trike trikes scooter swing swings slide playground park garden library zoo beach farm trip walk excursion bush forest kindy kindergarten centre center school room rooms preschool
  look looking listen wow oh ah ok okay hey hi hello kia ora nga mihi haere mai ka pai tino morena happy birthday merry welcome thanks thank note notes reminder follow absent sick goal goals plan planning observation observations date time age name names
  red blue green yellow orange purple pink black white brown grey gray silver gold rainbow
  big little small large long short tall high low good great nice lovely beautiful amazing busy quiet loud calm sad angry upset tired excited proud
  dinosaur dinosaurs caterpillar caterpillars butterfly butterflies worm worms bee bees bird birds chickens rabbit fish cat dog spider spiders insects bugs
  play playing pretend role sharing sorting counting climbing running jumping digging pouring mixing building making learning helping watching waiting trying talking exploring creating
  boots gumboots hats hat shoes socks coats sunscreen aprons bags lunchboxes blankets cushions mattress bottle bottles nappies toilet toileting
  loads heaps plenty bit end start beginning finally suddenly eventually afterwards meantime anyway basically actually apparently hopefully luckily
  miss mr mrs ms dr mister sir madam te reo papa earth sky father mother`,
);

/** Before a name, these make it a grown-up's: "Kaiako Sarah", "Miss Jo", "mum Karen". */
export const GROWN_UP_TITLES = words(
  `kaiako kaiawhina kaimahi whaea matua koka miss ms mrs mr mister madam sir dr doctor teacher teachers educator educators reliever relievers nurse constable officer sergeant firefighter fireman
  aunty auntie aunt uncle nana nan nanna nanny nonna nonno oma opa yiayia yaya lola lolo popo halmoni granny gran grandma grandpa grandad granddad grandfather grandmother koro koroua kuia poppa pop
  mum mums mummy mom mommy mam mama maman dad dads daddy papa pa father mother stepdad stepmum coach colleague coworker manager director principal president minister librarian vet farmer driver ranger pastor
  tutor student trainee assistant captain chef cook`,
);

/** After a name, these say what the person or thing is: "Sam (reliever)", "Snowy the rabbit", "Ollie the octopus". */
export const WHAT_THEY_ARE = words(
  `teacher teachers reliever relief kaiako kaiawhina kaimahi educator educators director manager owner cook chef cleaner gardener nurse doctor dentist vet librarian firefighter fireman policeman policewoman officer constable driver
  builder plumber electrician farmer photographer student trainee assistant aide coordinator principal leader parent mum mom mother dad father nana nan grandma grandpa grandfather grandmother koro kuia aunty auntie uncle colleague
  visitor volunteer coach therapist tutor ranger postie musician magician clown entertainer keeper zookeeper
  rabbit bunny guinea cat kitten dog puppy chicken hen chook rooster duck duckling goose fish goldfish turtle tortoise lizard gecko bird budgie parrot horse pony cow calf sheep lamb goat kid pig piglet mouse rat hamster frog tadpole snail
  worm caterpillar butterfly bee ladybird spider bear teddy tiger lion elephant giraffe monkey gorilla hippo zebra dinosaur t-rex dragon unicorn octopus shark whale dolphin penguin kiwi tuatara taniwha monster robot puppet doll toy train tank
  engine digger truck tractor bus car boat plane explorer snowman pirate giant fairy witch wizard king queen knight princess prince hedgehog possum kangaroo koala wombat emu kookaburra pukeko tui ruru weka`,
);

/** After a name, these make it a thing or a place: "Elsa dress", "Tui room", "Kōwhai tamariki". */
export const THING_AFTER = words(
  `dress dresses costume costumes cape crown wand mask doll dolls toy toys song songs music movie film show book books puzzle puzzles castle hat shirt t-shirt tshirt top undies pyjamas backpack bag lunchbox figurine figure sticker stickers
  teddy puppet puppets train truck car cars engine tank poster party cake box cutter cutters
  room rooms kindy kindergarten kindergartens centre centres center preschool school schools college park street road avenue lane beach bush gardens library zoo museum farm hill hills bay lake mountain island town city group groups class
  team teams whanau whare tamariki kids children babies toddlers educators teachers staff family families club day week petals chains berries tree trees seeds seed flower flowers patch corner table area shed holidays feathers nest`,
);

/** Names rare among under-sixes and common among the people who teach them: silence unless the note gives an age or the account has the child. */
export const GROWN_UP_NAMES = words(
  `karen susan suzanne sue linda sharon tracy tracey debbie deborah deb donna julie michelle lisa tania tanya joanne jo jodie jody wendy heather leanne kylie kelly stacey stacy mandy amanda nicole nicola nikki melissa mel rachel rachael rebecca bec becky sarah jenny
  jennifer jen kim kathy kathryn cathy catherine christine chris steve steven stephen stephanie steph dave craig greg wayne kevin gary brian neil bruce barry trevor andrea maree lynne lynn lyn sandra sheryl cheryl shirley judy judith janet janine jan pam pamela gail
  robyn glenda colleen yvonne vicki vicky theresa carol carolyn diane dianne denise trish patricia maureen noeline raewyn bronwyn bronwen jacqui jackie jacqueline paula belinda natasha simone vanessa rhonda marion marilyn lorraine loretta margie annette helen
  helena angela angie kirsten kirsty kristy kerry kerri hilary beverley bev brenda charlene darlene fay gaye gillian gill ingrid janice jill jillian joan joyce karina katrina kristine lesley lorna louise lynda lynette marie melanie nadine norma pauline
  philippa roslyn ros sally shelley shona sonya sonia tina toni tracie valerie val viv yolanda priyanka deepika sunita anita rekha kavita swati pooja shilpa manisha archana`,
);

/** What a person does: enough to show that even a word like "Hope" or "Will" is a child. Finite forms only. */
export const PERSON_VERBS = words(
  `said says asked asks told tells shouted shouts yelled yells whispered whispers called calls replied answered exclaimed explained announced suggested agreed argued sang sings hummed laughed laughs giggled giggles smiled smiles grinned cried cries frowned
  built builds painted paints drew draws wrote writes read reads made makes created creates climbed climbs jumped jumps hopped hops skipped skips ran runs walked walks crawled crawls danced dances rode rides raced races chased chases swung slid
  carried carries held holds gave gives took takes brought brings picked picks collected collects gathered placed places stacked stacks sorted sorts matched counted counts lined lines balanced balances poured pours tipped tips filled fills emptied scooped scoops
  mixed mixes stirred stirs washed washes dried dries fed feeds planted plants watered waters dug digs raked swept cut cuts glued glues stuck sticks taped threaded folded rolled rolls pushed pushes pulled pulls threw throws caught catches kicked kicks
  tried tries wanted wants chose chooses decided decides helped helps shared shares showed shows invited invites offered offers joined joins copied copies followed follows led leads waited waits listened listens watched watches noticed notices looked looks
  found finds hid hides pretended pretends imagined wondered wonders thought thinks knew knows remembered remembers learned learnt practised practiced pointed points waved waves hugged hugs clapped claps nodded shook sat sits stood stands knelt lay leaned
  ate eats drank drinks slept woke wore wears loved loves liked likes enjoyed enjoys needed needs handed hands passed passes tidied packed unpacked opened opens closed closes knocked knocks fixed fixes tapped banged squeezed pressed turned turns
  explored explores investigated experimented tested tests discovered compared measured negotiated comforted cuddled patted stroked rubbed touched tasted smelled smelt blew kept keeps used uses worked works played plays spent spends arrived managed manages
  started starts stopped stops finished finishes reached reaches moved moves cheered cheers insisted refused named names described retold recited signed gestured babbled cooed rocked wriggled spun span twirled marched stomped stretched curled cracked hammered sawed
  tightened added adds dressed lit lights tied ties put puts set sets cast casts formed forms popped pops fetched fetches grabbed grabs snatched squealed beamed sighed grumbled begged thanked apologised apologized sulked stared gazed peered peeked sniffed licked chewed munched
  sipped spat sneezed coughed yawned snored wished planned organised organized arranged assembled constructed connected attached clipped pegged stapled scribbled sketched outlined smeared sculpted moulded kneaded squished squashed flattened pinched
  paddled floated dived twisted tangled knitted sewed stitched wove plaited braided buckled unzipped undid brushed combed wiped mopped scrubbed rinsed sprayed bowled batted tossed flung hurled scored
  zipped buttoned peeled chopped sliced sprinkled spread dragged tugged hauled whistled tickled drummed guessed spelled spelt recognised acted performed bowed poked splashed dipped dabbed printed traced coloured colored decorated wrapped tucked hung dropped drops lifted lifts loaded parked drove drives steered pedalled pedaled scooted`,
);

/** Other words that can follow a child's name as its verb. */
export const OTHER_VERBS = words(
  `is was are were has had have did does didnt doesnt wasnt isnt werent hasnt hadnt couldnt wouldnt wont cant can could would might got gets goes went came comes saw sees put puts left leaves fell falls felt feels seemed seems became becomes stayed stays
  let lets began begins sent sends lost loses won wins met meets bit bites broke breaks spilt spilled struggled settled rested relaxed persisted persevered led swam swims flew flies grew grows ended`,
);

/** Work an adult does: whoever covered the shift or rang the parents is not a child. */
export const WORK_VERBS = words(`covered rostered supervised facilitated emailed phoned texted rang messaged relieved debriefed documented photocopied laminated enrolled audited covering`);

/** Words that end like a verb and are not one. */
export const NOT_VERBS = words(
  `morning evening nothing something everything anything thing string ring spring king wing ceiling clothing wedding during bring red bed shed seed need speed weed hundred indeed feed`,
);

/** Seen by the educator: "I noticed Zoe painting". */
export const SEEING_VERBS = words(`noticed observed saw watched heard spotted caught found see watch notice`);

/** Between a name and its verb. */
export const BETWEEN = words(
  `also just then really still again soon always often usually never even both all now first next finally suddenly immediately already almost nearly actually later once only eventually today yesterday there here`,
);

/** A name after one of these is not the one doing it. */
export const PREPOSITIONS = words(
  `with to for from at by beside besides near behind of on in under over around between against towards toward into onto about alongside without off through past above below opposite inside outside`,
);

/** Words that can start a new clause, so the name after them can be the one doing it. */
export const CLAUSE_WORDS = words(
  `and but so then when while because if after before until as that where once although though or since next today yesterday later meanwhile first finally`,
);

/** Rolls and reminders: a name with one of these beside it did not do anything. */
export const NOT_HERE = words(`absent away sick home late holiday holidays unwell leave leaving birthday nil none na`);

/** Who sends a visitor: "Emma from the library". Not "Mia from the Tui room". */
export const VISITS_FROM = words(`library zoo museum council police fire ministry plunket school university farm office shop bank hospital ambulance theatre church marae station`);

/** Whole phrases that hold a name but are a book, a song, a show or a place. Removed before reading. */
export const NOT_A_CHILD_PHRASES = [
  "jack and the beanstalk", "jack and jill", "hansel and gretel", "thomas the tank engine", "thomas the tank", "bob the builder", "dora the explorer", "fireman sam", "postman pat", "curious george", "george pig", "peppa pig",
  "paw patrol", "baby shark", "hairy maclary", "schnitzel von krumm", "the very hungry caterpillar", "winnie the pooh", "peter pan", "peter rabbit", "mary poppins", "harry potter", "humpty dumpty", "miss polly", "incy wincy", "mary had a little lamb",
  "old macdonald", "little red riding hood", "snow white", "buzz lightyear", "tinker bell", "captain hook", "charlie and lola", "ben and holly", "max and ruby", "alice in wonderland", "where the wild things are", "billy goat", "billy goats gruff",
  "hot wheels", "mark making", "rangi and papa", "ranginui and papatuanuku", "simon says", "duck duck goose", "going on a bear hunt", "mr whippy", "mr potato head", "kiri te kanawa", "ali baba", "rosa parks", "kate sheppard", "vincent van gogh", "van gogh", "claude monet", "jackson pollock", "frida kahlo", "henri matisse", "leonardo da vinci", "yayoi kusama", "colin mccahon", "te ao maori", "te reo maori", "te reo", "te whariki", "te papa",
  "te tiriti", "te whatu pokeka", "te kura", "te wa", "te taiao", "te ra", "te po",
];
