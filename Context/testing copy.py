from TikTokLive import TikTokLiveClient
from TikTokLive.events import ConnectEvent, JoinEvent, LikeEvent, CommentEvent, GiftEvent, FollowEvent, ShareEvent
# from json_db import upsert_db

client: TikTokLiveClient = TikTokLiveClient(
    unique_id="smackojacko_" #this user is activley streaming right now. 
)

@client.on(ConnectEvent)
async def on_Connect(event: ConnectEvent):
    print("connect Event", client.room_id)

@client.on(LikeEvent)
async def on_Like(event: LikeEvent):

    #line of operations: 
    #first variablize all important data from the like event.
    #what we need.
    #TimeofEvent. 
    #users tiktok profile info, -> unique_id, nickname, profile pic,
    #get user status, (is following, or not) 
    #total likes sent per this event, 

    #next we have to send this information to the "EVENT HANDLER"
    #event handler should have a queue for all events incoming, -> 
    # the event handler should cache a certian number of user profiles this way we dont always have to scan the whole database for one user. 
    # we can add paralelle processing for all events that are in the queue. 
    # check if user is in the cache, if not, then check the database, if no user -> create a user profile,
    #in a like event, the event handler should handle all user profile updates. 
        #user profile updates.

        #likesPerMinute = sum of -> (user.Likes_last_min)/ 60
        #comboMultiplierState = if LikesPerMinute > 100: 
        #comboMode = if likesPerMinute >= 100 and LikesPerMinute <= 200: 
        #comboMode = 2
        #elif (likesPerMinute >= 200 and LikesPerminuute <300):
        #comboMode = 3
        #elif (likesPerMinute >= 300):
        #comboMode = 4 
        #else:
        #comboMode = 1
        #CurrentcomboMultiplier = user.comboMultiplier + (comboMode *.5)
        #if Combomode = 1 current comboMultiplier should = 1. 
        #if comboMode = 1/2/3/4 -> apply the correct multiplier for the users Combo multiplier. 
        #shareState = if currenteventTime - lastShareTime >= ShareDurationMultiplier: 
        #calculate users multipliers -> if shareState = True, -> shareMultiplier = user.shareMultiplier, else = 1. 
        #calculate users total multiplier. -> TotalMultiplier = basemultiplier * combo_Multiplier * shareMultiplier * likeMultiplier
        #multiplier_sprites = take the total likes, multiply it by their total multiplier, and then add that total to the users total sprites. 
        #it should take the time of the event, add multiple vaules to the user, first is likes_last_min list, should append likes to this list, 
        #the objects in the likes_last_min should contain [[12,time],[14,time], [23,time]...] should contain objects with like count and time that those likes were sent. 
        #should do the same with total sprites collected where list contains 
        #should check the amount of time passed since last event, current_event - last event. = "amount of seconds passed" 
        #should update last event -> last_event_time = current_event_time
        #Calculate users Idle Sprites. calculate time passed since last event 
        #if users time passed <= one second: -time passed should equal one second. 
        #else, time passed = timepassed rounded to the lowest seconds passed.
        #follow Multiplier = 1 if not following, if Following follow Multiplier = 2. 
        #idle sprites = baseIdle* (fowllowMultiplier *(timepassed * idleMultiplier)) 
        #calculate total sprites earned. = idle sprites + multiplier Sprites. 
        #add this to the Total Sprites_last minute List. 
        #determine any acheivments method. 
        #determine any milestones. 
        # update user in database. 
        #next determine Global Stats. 
        # Total Sprites = all users in database sprites totaled. 
        # sprites per second global. = add every like events Total sprites collected, to the global sprites per minute list. 
        # likes per minute global = add every like event 
        # get users global 
        #finally provide proper display methods. based on the event. 
        #next send proper data to proper UI Sources. 
        #console display -> 
        #data to send to sources. users likes per second, users sprites per second. 
        #Discord display ->
        #Game Display. 

    unique_id = event.user.unique_id # this provides a users unique id. 
    pic = event.user.avatar_thumb.m_urls[0] #this provides the link for the users profile pic.
    nickname = event.user.nickname # this provides the user display name
    likes = event.count # this provides the number of likes provided per unit (range from 1-15) 
    follows = event.user.follow_info.follow_status == 1 #this is how to check if a user is already following a stream (if this is true, it should make both the user follow status true and the has followed statement true), otherwise its false and should be updated accordingly when a "follow event occurs"
    total = event.total #not really important. but there are other data objects that could be usefull. 
    #needs event time. (update the users last event time. but also checks how long since the last event time and increases their sprite collection by time in seconds passed * idle multiplier)
    #needs likes sent in last minute (checks if total is greater than 100, and then provides the user the combo state where all sprite collection is multiplied by 2)
    #this should hold a list of each like event as [[10,time],[14,time],[12,time]...] and as the list populates the oldest item that is greater than 1minute old should be removed. 
    #then the list items total should be evaluated and then the user should have their combo state updated. 
    #make sure user profile class and all data structures comply with the new event context.
    

@client.on(FollowEvent)
async def on_follow(event: FollowEvent):
    #this should create a new profile if its a users first event, otherwise their profile should already be in the db. 
    #update their profiles idlemultiplier by +1 if acording the apropriate context. meaning it should check if they have "has followed element" and if "True"
    #then it skips adding the users idle multiplier. or if they following for the first time meaning following was False, and has followed is also False, then their 
    #profile should update both following and has followed to true. 
    #each event should have a display in recent events pane
    #on follow event should display "Username Followed, idle multiplier +1 -> 2.4 -3.4
    # CHECK FOR ACHEIVEMENTS.  ALL ACHEIVMENTS ARE WORTH +1 UPGRADE STONE"

@client.on(CommentEvent)
async def on_Comment(event: CommentEvent):
    """comments should have various checks in place, they should add to the users comments list, it should check if it is game interaction comment
    if it is a game interaction comment it should have "#" in it. comments can only count toward the total comments if they are over 6 character long.
    users can upgrade their profile. recent events pane should only display if a user uses upgrades. 
    recent events should show -> "Username used 10 Upgrade stones, like multiplier +1.4x -> 4.9x -> 6.3" or something. 
    so check for respective user comments for game responses. and then do the respective upgrades to the users profile etc...
    and then check for valid comment and incriment their user comments value. and then that should check if it reached an acheivement or not. by the way.. ALL ACHEIVMENTS ARE WORTH +1 UPGRADE STONE. 
    """
    unique_id = event.user.unique_id
    comment = event.comment

@client.on(ShareEvent)
async def on_Share(event: ShareEvent):
    """on a share event incriment user profile total shares, change userstate to in share bonus multiplier, check event. time. add the share event multipliers to the sprite collection respectivley.
    make sure this only last for that user for the duration of the time according to their share bonus time duration. 
    user profile should have "temporary sprite multiplier" where the share multiplier is added to it only temporarily, and then users like multiplier is adding this temporary sprite multiplier only for the duration of the temp sprite multiplier.
    this temp multiplier should also be incorporated when a user enters the "combo bonus mode" where if they have over 100 likes within the last minute their sprites are multiplied by 2.
    also lets add the combo multiplier as a users data object. meaning they can also upgrade it and do the respective upgrades.
    event text should display "UserName Shared, +10x multiplier for 30 seconds"  
    """
    user = event.user.unique_id
    shared = event.shared

@client.on(GiftEvent)
async def on_Gift(event: GiftEvent):
    """on a gift event, users should have their total sprites increased by 100*Likemultiplier*total diamonds. 
    gift events should display "user sent 20 diamonds: +1234 sprites, +20 upgrade stones."
    also everytime a user reaches an acheivement that acheivemtn should display. 
    "user ACHEIVMENT: FIRST 100 LIKES SENT." or "user ACHEIVMENT: FIRST 1000 SPRITES COLLECTED"
    
    """

    diamonds = event.gift.diamond_count
    name = event.gift.name

if __name__ == "__main__":
    client.run()