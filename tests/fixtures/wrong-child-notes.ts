/**
 * The wrong-child gate (23 December 2026): 120 made-up group notes, three to
 * five made-up children in each, written and labelled by hand BEFORE the sorter
 * was changed to pass them. None is a real child, a real note, or one of the 30
 * the board used (storyloop-ops/build-2026-12-22/meeting).
 *
 * One line of the note a row: `who| its words`.
 *   a b c d e  the children it is really about, in the order of `kids`
 *   *          sets the scene for every child in that moment
 *   -          about nobody on the list: an adult, a job, another child
 *   #          a day or a name written as a heading, not a line to sort
 * `>` before the words starts a new line of the page, `>>` a new paragraph.
 * A child a line names as taking part counts; one it only mentions
 * ("where Zoe usually sits") is after a tilde: `b~c|`.
 */
export type LabelledLine = { text: string; about: string[]; mentions: string[]; kind: "child" | "scene" | "nobody" | "heading" };
export type LabelledNote = { id: string; kids: string[]; note: string; lines: LabelledLine[]; /** The paragraph each line stands in, for "everyone in that moment". */ moments: number[] };

const RAW = `
Mia Tama Zoe
a| Mia tipped the jug down the pipe.
a| She ran to catch it at the other end.
b| Tama held the pipe still.
b| He said "I am the plumber".
c| Zoe watched from the step.
c| Then she brought over a second jug.

Aroha Nikau Leo Isla
*| Wet morning so we were inside.
ab| Aroha and Nikau pulled out the train set.
b| He made the track go under the table.
a| She said "that's the tunnel".
c| Leo cried when the bridge fell.
c| Took a while to settle.
d| Isla gave him the red engine.

Finn Ruby Sione
a| Finn was first up the climbing frame.
-| Kaiako Jan stood underneath.
b| Ruby wanted a hand.
b| "Hold me" she said.
c| Sione went up the other side.
c| He jumped off the top and landed on both feet.
*| They were all very proud.

Harper Eli Poppy Noah
a| Harper brought in a bird's nest.
a| She said her poppa found it.
b| Eli counted the feathers.
b| Got to eleven.
c| Poppy asked where the birds were now.
d| Noah thought they had gone on holiday.
*| We looked it up in the big bird book.

Ella Max Hana
#| Mon
a|> Ella wrote an E.
b| Max wrote an M.
c| Hana can do her whole name, H to A.
#|> Tues
b|> Max - block corner most of the day
c|> Hana - would not leave the swing

Grace Will Rose
a| Grace planted the beans.
b| Will dug the holes with the big trowel.
c| Rose found a worm and would not put it down.
c| She called it Brian.
b| He wanted a hold.
*| Will be good to see if they come up.

Kai Lily Tane
a| Kai was making a fort behind the couch.
b| Lily took the cushions.
a| He yelled "that's my wall!"
c| Tane found two more.
ac| Kai and Tane built it back up.
*| Kai was late today so they had plenty of time.

Sofia Ari Theo Maia
a| Sofia painted a rainbow.
a| Started with purple.
b| Ari mixed all the colours together and got brown.
b| He was thrilled.
c| Theo printed with his hands.
d| Maia hung the pictures up for everyone.
abcd| All four of them washed the brushes.

Ivy Daisy Jack
ab| Ivy and Daisy had the dolls in the water.
a| Ivy washed the hair.
b| Daisy said the soap was in the baby's eyes.
c| Jack wanted to do the towel.
a| She let him.
b| "Careful, she's cold."

Lucas Mei Tui
a| Lucas lined up eight cars.
b| Mei parked hers at the end.
a| He said "nine now".
c| Tui drove the digger through the lot.
a| There were tears.
c| We talked about asking first.

Oliver Amelia Hunter
a| Oliver has been telling everyone about his new brother.
a| The baby is called Jude.
b| Amelia said she has a baby too.
b| Hers is a cat.
c| Hunter asked if babies can eat toast.
*| Lots of talk about babies at the lunch table.

Charlotte Wiremu Ava Samuel
a| Charlotte did the monkey bars, all six rungs.
a| First time without help.
b| Wiremu cheered the loudest.
cd| Ava held Samuel's hand on the beam.
d| He wobbled but he did not fall.
c| "You did it Sam" she told him.

Manaia Tyler Freya
#| Water play
a|> Manaia: filled every bottle to the top. Screwed the lids on herself.
b|> Tyler: poured from up high to make bubbles
c|> Freya: wet from head to toe. Loved it.

Ethan Chloe Anika Levi Mila
a| Ethan started a pizza shop.
b| Chloe took the orders on a clipboard.
c| Anika wanted pineapple.
a| He said "we don't do that here".
d| Levi delivered them on the trike.
e| Mila paid with leaves.
b| She gave her change.

Tama Mia Zac
ab| Tama was pushing the wheelbarrow and Mia was in it.
b| She was laughing her head off.
c| Zac asked for a go.
c| Waited ages.
a| When it was his turn he helped him get in.

Liam Olive Jasper Edie
a| Liam did not want his mum to leave.
a| He stood at the window.
b| Olive went and stood next to him.
b| She didn't say anything.
c| Jasper brought him the dinosaur book.
d| Edie said "my mum comes back after sleep time".
a| By morning tea he was fine.

Nina Kahu Beau
abc| Nina, Kahu and Beau have been at the carpentry table every day this week.
a| Nina is after a boat.
b| Kahu hammered fifteen nails into one bit of wood.
b| Just because.
c| Beau sawed all the way through.
c| "Look, two!"
*| Safety glasses on the whole time.

Emily Rangi Scarlett
#| Tues - sandpit
a|> Emily made a birthday cake with sticks for candles
b|> Rangi blew them out
b|> then did it again
c|> Scarlett sang happy birthday three times

Jude Matilda Henry Zara
a| Jude found a cicada shell on the fence.
b| Matilda would not touch it.
b| She said "it's looking at me".
c| Henry put it on his jumper like a badge.
d| Zara found four more.
d| She lined them up biggest to smallest.
-| Must get the magnifying glasses out tomorrow.

Alice Ben Tavita
a| Alice read the bear book to the little ones.
a| Did all the voices.
b| Ben said "again".
c| Tavita turned the pages for her.
*| Everyone was so quiet.

Marama Joshua Piper
a| Marama looked for the moon out the window.
b| Joshua told her it only comes at night.
a| She pointed.
a| "There it is."
b| He had to come and look for himself.
c| Piper drew it, a white circle on black paper.

Lachlan Ruby Imogen
#| Tuesday 3/11
a|> Lachlan spent the morning with the magnet blocks.
a| Built a garage with a door that opens.
b| Ruby parked the fire truck in it.
c| Imogen asked how the door worked.
a| He showed her twice.

Aiden Bella Cooper Dylan
a| Aiden and his scooter are inseparable at the moment.
b| Bella made him stop at the crossing.
b| "Red light!"
c| Cooper was the policeman.
d| Dylan got a ticket.
d| He thought it was the best thing ever and asked for another.

Tomasi Willow Reuben
a| Tomasi sang the welcome song by himself this morning.
b| Willow did the actions.
c| Reuben hid behind the shelf.
c| He joined in on the last verse.
-| Rang his nana to tell her.

Sienna Hugo Pania Oscar
ab| Sienna and Hugo were arguing over the red cape.
b| He had it first.
a| She said she had it yesterday.
c| Pania found a blue one in the dress up box.
c| "Now there's two."
d| Oscar just wanted the mask.

Lily Ngaire Tom
a| lily built a zoo with the wooden animals.
a| she put the lions far away from the sheep.
b| ngaire fed them leaves.
c| tom opened all the gates.
a| lily was not happy.
c| he said they wanted to see each other.

Isaac Penny Rewi
a| isaac on the bikes all morning
b|> penny did puzzles, the 48 piece one
c|> rewi fell off the step, ice pack, fine after five minutes
c|> went straight back up

Mia Tama Lola
#| Mia
a|> dug a river in the sandpit
a|> asked for the hose
a|> "it needs to go to the sea"
#|>> Tama
b|> built the bank up when it leaked
bc|> told Lola not to stand there
#|>> Lola
c|> stood there

Georgia Fetu Max
a| Georgia's tower was taller than she was.
b| Fetu measured it with string.
c| Max said "don't breathe".
*| It lasted until lunch.
a| She was so careful putting the last one on.

Summer River Blake
a| Summer made a daisy chain.
b| River was looking for frogs in the long grass.
b| He found a snail instead.
c| Blake picked the flowers for her.
*| Summer is nearly here and the grass is getting long.

Hazel Arlo Toby Quinn
#| Wed - baking
a|> Hazel measured the flour
b|> Arlo cracked the egg. Shell and all.
c|> Toby stirred. Tongue out the whole time.
d|> Quinn licked the spoon before it went in the oven
*|> cheese scones, ate the lot

Mason Tessa Ihaia
a| Mason told us his grandad drives a real truck.
b| Tessa said her grandad is a truck.
c| Ihaia laughed so hard he fell off the mat.
b| She said it again for him.
a| "No, he drives it."

Nora Felix Te Ao
a| Nora wrapped the baby and put it on her back.
b| Felix made it a bottle.
c| Te Ao sang to it.
c| Same song his nan sings.
a| She walked up and down until it was asleep.

Zoe Zac Zara
a| Zoe is still working on scissors.
b| Zac cut a straight line today.
c| Zara cut her fringe.
c| Mum has been told.
a| She got half way round the circle.

Violet Koa Archie
a| Violet asked why the sky is blue.
b| Koa said it's the sea up there.
c| Archie said "then why don't we get wet".
a| She thought about that.
abc| The three of them lay on the grass looking up for ages.

Eva Jordan Mereana Luca
a| Eva found it hard to share the glitter today.
b| Jordan asked nicely.
b| He waited, asked again, then came to get me.
c| Mereana tipped some into a lid for him.
d| Luca said "that was kind".
a| Eva had a think and gave her some gold.

Sam Billie Ofa
a| Sam climbed the big tree up to the second branch.
b| Billie was the lookout.
c| Ofa brought the rope.
c| She tied it round the trunk three times.
a| He asked how to get down.
-| Tamsin helped with that.

Heidi Jayden Manu
a| Heidi is learning to whistle.
b| Jayden can already do it.
b| He showed her with his lips.
c| Manu blew so hard he spat.
*| Everyone was in fits.

Alfie Beth Cody Dot
#| Thurs
a|> Alfie - scooter - over the ramp w no hands
b|> Beth - drew a map of the playground, put the taniwha under the bridge
c|> Cody - quiet today, stayed near me
d|> Dot - first full day!! ate all her lunch

Ryan Priya Lani
a| Ryan had the tape measure.
b| Priya wrote down the numbers.
b| Her 5 was backwards and she fixed it herself.
c| Lani lay on the floor to be measured.
c| "How many am I?"
a| He said "you are one hundred".

Noa Ellie George
a| Noa was the doctor.
b| Ellie had a sore tummy.
a| He listened to it with the cup.
c| George drove the ambulance.
a| "You need a plaster and some soup."
b| She was better straight away.

Evie Tipene Ollie
a| Evie has stopped using her dummy at sleep time.
b| Tipene still likes his blanket.
c| Ollie did not sleep.
c| Did a puzzle on the bed with the torch instead.
*| Quiet room today.

Hope Joy Ted
a| Hope poured the tea.
b| Joy passed the biscuits round.
c| Ted took three.
b| She told him one each.
c| He put two back.
*| Hope to do this again with the real teapot.

Phoenix Bailey Jett Romy
a| Phoenix made wings out of the scarves.
b| Bailey was a cat.
c| Jett was the car that nearly ran over the cat.
d| Romy was the vet.
d| She put a bandage on the tail.
b| Meowed the whole way through.

Caleb Ana Talia
a| Caleb asked for the tricky puzzle.
b| Ana sat beside him and found the edges.
c| Talia had a piece in her pocket.
c| She gave it back at the end with a big grin.
ab| They high fived.

Ari Wren Moss
a| Ari counted the stairs in te reo.
b| Wren counted them in English.
c| Moss jumped down two at a time.
c| Said "rua! rua! rua!"
a| He got the same number as her.

Mia T Mia R Kobe
a| Mia T was in charge of the glue.
b| Mia R did the sparkles.
a| Mia T said there was too much.
c| Kobe stuck his to the table.
b| Mia laughed and laughed.

Eliza Hemi Frankie
#| Fri - trip to the library
a|> Eliza held my hand on the crossing.
b| Hemi pushed the button.
c| Frankie waved at the bus driver and he waved back.
a| She picked a book about sharks.
b| "I want the shark one."
*| Library bags due back next week.

Louis Clara Tevita Ayla
a| Louis is fascinated by the washing machine.
a| He sat in front of it for a full cycle.
b| Clara told him it was the news.
c| Tevita put a sock on his hand and made it talk.
d| Ayla hung the washing on the low line.
d| Pegs are getting easy for her.

Rosie Dane Kiri
a| Rosie had a tooth out!
b| Dane wanted to see the gap.
c| Kiri said the tooth fairy came to her house too.
a| She got two dollars.
b| He is checking all of his now.

Hudson Paige Moana
a| Hudson rolled down the hill.
b| Paige rolled down after him.
b| She got dizzy and sat down hard.
c| Moana went backwards.
abc| Again and again, all three, until the bell.

Asher Lucy Tariq
a| Asher built a rocket from the big boxes.
b| Lucy drew the buttons on.
b| "This one is for snacks."
c| Tariq did the countdown from ten.
c| He missed out seven.
*| Blast off happened about six times.

Leilani Ned Cora
a| Leilani danced with the ribbons.
b| Ned was on the drum.
c| Cora stood at the edge.
c| She tapped her foot.
c| Then a ribbon.
c| By the last song she was in the middle of it.

Milo Greer Tahu
a| Milo is into spiders.
b| Greer is not.
c| Tahu carried it outside on a piece of card.
c| "Go home spider."
b| She came out from behind me after that.

Ayaan Bonnie Heath
a| Ayaan told us about Diwali at his house.
b| Bonnie asked if there was cake.
a| He said there are sweets and lights and his aunty dances.
c| Heath wanted to make a light.
abc| So we did, the three of them painted jars.

Esme Rory Nate Jo
a| Esme had a wobbly start after the long weekend.
b| Rory saved her a seat.
c| Nate said "I missed you".
d| Jo gave her a drawing of the two of them.
a| She was smiling by mat time.

Dex Margot Aperahama
a| Dex was up to his elbows in the clay.
b| Margot made a pinch pot.
b| Tried to put a handle on.
b| It fell off and she tried again with water.
c| Aperahama rolled a snake as long as the table.

Tia Finlay Joe
#| Mon am
a|> Tia took the register for me. Read every name out.
b| Finlay said "present" in a robot voice.
c| Joe copied him.
*| Fun start to the week.

Kate Rua Bodhi
a| Kate asked for a story about a horse.
b| Rua made one up on the spot.
b| It had two horses and a fire.
c| Bodhi did the noises.
a| She clapped at the end.

Isabella Cam Losa
a| Isabella put her gumboots on the right feet.
b| Cam did not.
b| He walked round like that all morning.
c| Losa told him "they are cross with each other".

Jonah Skye Matiu
ab| Jonah and Skye worked out how to get the kite up.
b| Skye ran.
a| Jonah let go at the right time.
c| Matiu shouted "it's flying!"
b| She didn't look back until the end of the field.

Sadie Ezra Tui Miles
a| Sadie found the tap left on.
a| She turned it off and told us water is precious.
b| Ezra put a bucket under the drip.
cd| Tui and Miles carried it to the garden together.
cd| Spilt half.
b| He put the bucket back every time.

Neve Bruno Kaia
a| Neve asked what a wedding is.
b| Bruno said it's when you get a cake.
c| Kaia went to one on Saturday.
c| She was the flower girl.
c| "I threw them on the floor and nobody was mad."

Angus Tilly Wai
a| Angus wanted to be the baby.
b| Tilly fed him pretend porridge.
a| He spat it out.
b| "No thank you baby."
c| Wai rocked the cradle with his foot.

Teddy Bea Koru
a| Teddy brought in a caterpillar from home.
b| Bea made it a house in a jar.
c| Koru got the leaves.
c| He checked with me which ones it eats.
*| Swan plant is nearly bare so we need another.

Dominic Iris Sefa
ab| Dominic hit Iris with the spade.
b| Iris cried.
a| He said sorry without being asked.
c| Sefa got her a cold flannel.
b| She was back in the sandpit five minutes later.

Lottie Zane Hiwa
a| Lottie did a forward roll!!
b| Zane did one too, sort of sideways
c|> Hiwa held the mat down so it wouldn't slip
c|> she takes that job very seriously

Rocco Agnes Tasi
#| Wed. - wet day, hall
a|> Rocco ran laps
b|> Agnes was the starter, ready steady go
c|> Tasi came second and was happy about it
a|> he did nine

Finley Marlow Ngaio
a| Finley asked how the lights turn on.
b| Marlow said electricity comes from the wall.
c| Ngaio drew a wire from the wall to the sun.
c| Her idea was the sun charges up the wall.
a| He liked that.

Maddie Oki Vera Ted
a| Maddie hasn't been well.
a| Back today and a bit clingy.
b| Oki brought her the soft rabbit.
c| Vera said "do you want to be the shopkeeper".
d| Ted bought everything in the shop.
a| She was laughing by eleven.

Xavier Lena Tamati
a| Xavier was in the reading corner with the bus book.
b| Lena sat down and he moved over for her.
b| She pointed at the driver.
a| "That's Dad" he said.
c| Tamati has the same book at home.

Ralph Sana Jai
a| Ralph's shoe came off in the mud.
b| Sana pulled it out.
b| She fell over backwards.
c| Jai thought they did it on purpose and jumped in too.
*| Three loads of washing.

Leah Hoani Curtis
a| Leah made a sign for the block corner.
a| It says STOP NO BOYS.
b| Hoani could not read it so in he went.
c| Curtis asked her what it said.
a| We had a good chat about who the blocks are for and she crossed out the last bit.

Zeb Mabel Tino
a| Zeb said a bad word at lunch.
b| Mabel said it too.
c| Tino asked what it means.
-| Oh well.
a| He told his dad all about it at pick up.

Juno Kit Paora Bess
a| Juno balanced a plank over a tyre.
b| Kit got on one end.
c| Paora got on the other.
b| He went up.
c| He went down.
d| Bess said "you need someone in the middle" and she was right.

Annie Vihaan Moe
a| Annie peeled her own mandarin, first time.
b| Vihaan gave me his peel to put in the compost.
c| Moe ate his peel.
c| Pulled a face.
c| Ate some more.

Lexi Tau Gus
a| lexi: painted the fence with water
b|> tau: told her it was disappearing
a|> lexi: "paint it again then"
c|> gus: brought more water, 5 trips

Flora Benji Anahera
a| Flora can hop on one leg now.
b| Benji can hop on both.
c| Anahera said that's jumping.
b| He said it isn't.
*| The debate went on all through lunch.

Ava Beau Cleo Dom
ab| Ava & Beau - shop. Sold me a shoe for ten dollars.
cd|> Cleo & Dom - trains. Shared the bridge without any help.

Nico Harriet Tane
#| 12 November
a|> Nico hid in the hut at pack up time.
b| Harriet found him.
b| She didn't tell.
c| Tane told.
a| He came out when we started the music.

Pearl Jax Mikaere
a| Pearl told the group about her trip to Fiji.
a| There was a pool with a slide.
b| Jax wanted to know if she saw a shark.
a| She did not.
c| Mikaere has seen one at Kelly Tarlton's.
c| "It smiled at me."

Bobby Sylvie Rawiri
a| Bobby moved the ladder over by himself.
b| Sylvie told him to ask first.
a| He put it back.
a| Then asked.
c| Rawiri and I held the bottom.

May June Robbie
a| May dressed the doll for winter.
b| June dressed hers for the beach.
b| She put sunglasses on it.
c| Robbie undressed both of them.
*| May have to put the dolls away for a bit.

Elsie Kahurangi Pete
a| Elsie wants to know how deep the hole is.
b| Kahurangi climbed in.
b| "Up to my tummy."
c| Pete filled it back in.
b| She was still in it.

Ozzie Tara Wynn
a| Ozzie found his name on the birthday chart.
b| Tara found hers.
c| Wynn could not find his.
-| My fault, it had fallen off.
c| He wrote a new one, all four letters.

Ruby Theo Nikau Isla
ab| Ruby and Theo raced the snails.
a| Hers was called Flash.
b| His went the wrong way.
c| Nikau drew the finish line.
d| Isla had the stopwatch round her neck.
d| "Go go go go."

Conor Dahlia Hēmi
a| Conor thinks there is a monster in the shed.
b| Dahlia went in with a torch.
c| Hēmi stood at the door holding her jumper.
b| She said "it's only a rake".
a| He went in after that.

Tilda Marcus Aroha
a| Tilda painted her mum, her dad and the baby.
b| Marcus painted his mum twice because he has two.
c| Aroha painted a heart.
c| She said "that's what my name is".

Fergus Mina Tawhiri
a| Fergus asked if worms have eyes.
b| Mina put one on her palm to look.
b| "I can't see any."
c| Tawhiri said they see with their skin.
c| His koro told him that.
a| He is going to ask his mum if it's true.

Gemma Sol Tūī
a| Gemma tipped out the whole basket of shells.
b| Sol sorted them by colour.
c| Tūī put one to her ear.
c| Eyes got very big.
b| He wanted to hear it too.

Lana Percy Tau
#| Tues 10 Nov. Outside.
a|> Lana - over the A frame, no help
b|> Percy - under the A frame, said he was a troll
c|> Tau - billy goat
abc|> kept it going for half an hour!

Astrid Callum Maihi
a| Astrid fell asleep in her lunch.
b| Callum moved her cup so it wouldn't spill.
c| Maihi whispered "shhh" to the whole table.
a| We carried her to bed.

Lincoln Uma Sione
a| Lincoln knows all the planets.
b| Uma only likes the one with the ring.
c| Sione said earth is the best because it has his house.
a| He told them Pluto isn't one any more.
b| She said "poor Pluto".

Bella Hone Ruth
abc| Bella, Hone and Ruth made a band.
b| The pots were his idea.
a| Bella sang.
c| Ruth had two lids.
c| She counted them in every time.

Tommy Eden Kauri
b| Eden wrote an E.
a| Tommy wrote a T.
c| Kauri wrote a K and then the rest.
c| K A U R I.
a| He held his up to the window so the light came through.

Remy Alba Jacob
a| Remy won't eat anything green.
b| Alba told him peas are sweets.
a| He ate one!
c| Jacob ate the rest off his plate when he wasn't looking.
*| Will try beans on Monday.

Sunny Fox Marnie
a| Sunny made a den for the bear.
b| Fox brought the leaves.
c| Marnie said bears sleep all winter.
a| She turned the light off for it.
*| Sunny day tomorrow so we can take it outside.

Tasman Odette Isaia
a| Tasman poured the paint straight on to the paper.
a| Tipped it to make it run.
b| Odette said it looked like lightning.
c| Isaia did one with four colours.
c| His ran right off the edge.

Bryn Lulu Mahi
a| Bryn had the hose.
b| Lulu got sprayed.
b| She was NOT happy.
a| He said it slipped.
c| Mahi fetched a towel.
b| "Say sorry to my dress."

Edward Hinemoa Tess
a| Edward read us the numbers off his bus ticket.
b| Hinemoa had a ferry ticket.
c| Tess made tickets for everybody.
c| She would not let me on without one.

Vince Orla Tiaki Mabel
#| Garden
a|> Vince: watered the seeds and his own feet
b|> Orla: told us strawberries were ready, she had already eaten two
c|> Tiaki: counted 14 snails. Put them over the fence.
d|> Mabel: picked parsley for the kitchen

Raf Winnie Kepa
a| Raf's mum had her baby on Sunday.
b| Winnie made a card for him to take home.
c| Kepa asked what the baby can do.
a| "Nothing yet" he said.

Stella Dante Awhina
a| Stella is learning to tie a bow.
b| Dante held the loop for her.
a| Got it on the seventh go.
c| Awhina wants hers done now too.
a| She did it for her.

Billy Nell Hari
a| Billy stacked the tyres.
a| Five high.
b| Nell got inside.
b| All we could see was her hair.
c| Hari called the fire brigade on a banana.

Theo Max Louie
abc| The boys were in the mud kitchen.
a| Theo made soup.
b| Max made a cake.
c| Louie made a mess, his words.
a| He stirred it with a stick and tasted it before I got there.
c| "It's meant to be like that."

Isla Orlando Teuila
a| Isla walked the whole beam with her arms out.
b| Orlando said she looked like a plane.
c| Teuila went next.
c| She held my hand until the middle, then let go.
b| He is going to try tomorrow, he says.

Skyla Reid Hohepa
#| Skyla
a|> new baby brother, a bit tearful
a|> liked the playdough
#|> Reid
b|> all about trucks
b|> shared the yellow one!
#|> Hohepa
c|> sang to the plants

Ivy Tane Sol Ngaio
a| Ivy made a list of who could come to the party.
b| Tane was not on it.
b| He came to tell me.
c| Sol said he could have his turn.
a| Ivy said the list was only for the first party.
d| Ngaio is bringing the cake to both.

Heath Mila Kairo
abc| Heath, Mila and Kairo's bridge is still standing.
b| Mila put a sign on it.
c| Kairo tests it every morning with the heavy truck.
a| He said "it's day four".

Dora Ellis Whetu
a| Dora asked me to write down her story.
a| It was about a dog who could drive.
b| Ellis said dogs can't reach the pedals.
a| She changed it to a tall dog.
c| Whetu drew the pictures.

Roman Sofie Tama
#| Mon
a|> Roman bit another child
b|> Sofie settled well, first drop off without tears
#|> Tues
c|> he pushed the trolley round for the cook all morning
c|> Tama is so gentle with the eggs

Ellie Jasper Pania
a| ellie: got her shoes on by herself! took 6 mins
b|> jasper: still asking for his dad at rest time, better after the song
c|> pania - helped the little ones find their hats. such a big heart

Cassie Leon Rongo
a| Cassie drew a treasure map;
b| Leon followed it;
c| Rongo buried the treasure.
c| He forgot where.
a| She drew another one with an X on it.
b| "It's under the slide!"

Nate Cherry Hana
#| Nate and Cherry
ab|> made potions with petals and water
ab|> named them all
b|> Cherry's was for growing tall
#|>> Hana
c|> tested one on her bear

Eddie Mae Tangaroa
a| Eddie sat with his back to us all morning.
b| Mae asked if he was sad.
a| He nodded.
b| She sat with her back to us too.
c| Tangaroa got them both a cushion.
ab| They came to the mat together.

Oliver Zoe Ariki Bonnie
#|  Oliver:
a|> asked for the hammer, waited for his turn
#|> Zoe:
b|> "I am the boss of the nails"
b|> gave them out one at a time
#|> Ariki & Bonnie:
cd|> sanded the same bit of wood from both ends

Lewis Tarni Jarrah
#| Monday
*|> Uncle Ray came to do the fire pit with us.
a|> Lewis asked if the smoke hurts the birds.
b|> Tarni carried the kindling, one stick at a time.
c|> Jarrah showed him where to stand so the wind was behind.
b| She sat right through the story.

Matilda Arjun Beth Cooper
#| Thu
a|> matilda and the new girl did the big floor puzzle
-|> she is called Wendy, starts Monday
b|> arjun hung upside down on the bar for a count of 20
c|> beth counted
d|> cooper. hat off again. hat on. hat off.

Tama Zoe Finn Marie
a~b| Tama sat where Zoe usually sits.
b| She did not mind at all.
c~a| Finn wants a haircut like Tama's.
d| Marie cut everyone's hair with her fingers.
c| "Not too short" he said.
*| Very busy salon.

Hana Oscar Rere
*| We had a quiet day with only the three of them.
a| Hana made a card for her nana.
b| Oscar did the stamp.
b| He pressed so hard it went through.
c~a| Rere did a card without Hana's help.
c| It has eleven hearts on it.
-| Post them on the way home.
`;

const KINDS: Record<string, LabelledLine["kind"]> = { "*": "scene", "-": "nobody", "#": "heading" };

export const WRONG_CHILD_NOTES: LabelledNote[] = RAW.trim().split(/\n\s*\n/).map((block, index) => {
  const [first, ...rows] = block.split("\n");
  // "Te Ao" and "Mia T" are one name each.
  const kids = first.trim().replace(/\bTe Ao\b/, "Te_Ao").replace(/\bMia ([A-Z])\b/g, "Mia_$1").split(/\s+/).map((name) => name.replace("_", " "));
  let note = "";
  let moment = 0;
  const lines: LabelledLine[] = [];
  const moments: number[] = [];
  for (const row of rows) {
    const [, who, starts, words] = /^([a-e*#-]+(?:~[a-e]+)?)\|\s*(>{0,2})\s*(.+)$/.exec(row) ?? [];
    if (!words) throw new Error(`note ${index + 1}: ${row}`);
    if (starts === ">>" || (who === "#" && note)) moment += 1;
    note += !note ? words : `${starts === ">>" ? "\n\n" : starts === ">" ? "\n" : " "}${words}`;
    const [about, mentions = ""] = who.split("~");
    const names = (letters: string) => [...letters].map((letter) => kids["abcde".indexOf(letter)]);
    const kind = KINDS[about] ?? "child";
    lines.push({ text: words, about: kind === "child" ? names(about) : [], mentions: names(mentions), kind });
    moments.push(moment);
  }
  return { id: `w${String(index + 1).padStart(3, "0")}`, kids, note, lines, moments };
});
