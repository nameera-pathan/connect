const jwt = require('jsonwebtoken')
const validator = require('validator')
const bcrypt = require('bcrypt')
const Conversation = require('../models/conversation')
const User = require('../models/user')
const Message = require('../models/message')
const {validateRegistrationData, validateLogin} = require('../utils/helpers')

const register = async (req, res) => {
    try {
        // console.log(req.body)
        // console
        validateRegistrationData(req.body)
        const {name, email, password, username} = req.body
        const user = new User({ 
            name, email, 
            phonenumber: req.body.phonenumber ? req.body.phonenumber : '' ,
            password,
            username: username? username.toLowerCase() : ''
        })
        let isNew = user.isNew
        const data = await user.save()

        // access_token
        const access_token = await jwt.sign({id:data._id}, process.env.ACCESS_TOKEN_SECRET, {expiresIn:'1d'})
        const refresh_token = await jwt.sign({id:data._id}, process.env.REFRESH_TOKEN_SECRET, {expiresIn:'30d'})
        res.cookie("refreshtoken", refresh_token, {
            httpOnly:true,
            path:"/api/v1/refreshtoken",
            maxAge: 30 * 24 * 60 * 60 * 1000  // 30 days
        })

        res.send({
            message: 'Registration successful',
            data :{
                id:data._id,
                name: data.name,
                email: data.email,
                picture: data.picture,
                status: data.status,
                token: access_token,
                phonenumber: data.phonenumber,
                username: data.username,
                friends: data.friends,
                followers: data.followers,
                following: data.following,
                requests:data.requests,
                notifications:data.notifications,
                socials: data.socials,
                bio: data.bio,
                isNew: isNew
            }
        })
    } catch (err) {
        if (err.errorResponse && err.errorResponse.keyPattern.email === 1){
            res.status(403).send('Email already exist!')
        }else if(err.errorResponse && err.errorResponse.keyPattern.username === 1){
            res.status(403).send('username already exist!')
        }
        else res.status(400).send(err.message) 
    }
}

const login = async (req, res) => {
    try {
        validateLogin(req.body)
        const {email, password, username, text} = req.body
        let user
        // console.log("includes --------->", text.includes("@"))
        if(email){ user = await User.findOne({email}) }
        if(username){ user = await User.findOne({username})  }
        if(!user) throw new Error('User not found!')
        // console.log('user ----------------->',user)    
        const isPasswordValid = await bcrypt.compare(password, user.password.toString())
        // console.log("valid ----> ", isPasswordValid)
        if(!isPasswordValid) throw new Error('Invalid credentials!')

        // access_token
        const access_token = await jwt.sign({id:user._id}, process.env.ACCESS_TOKEN_SECRET, {expiresIn:'1d'})
        const refresh_token = await jwt.sign({id:user._id}, process.env.REFRESH_TOKEN_SECRET, {expiresIn:'30d'})
        res.cookie("refreshtoken", refresh_token, {
            httpOnly:true,
            path:"/api/v1/refreshtoken",
            maxAge: 30 * 24 * 60 * 60 * 1000  // 30 days
        })

        res.send({
            message: 'Login successful',
            data: {
                id:user._id,
                name: user.name,
                email: user.email,
                picture: user.picture,
                status: user.status,
                token: access_token,
                phonenumber: user.phonenumber,
                username:user.username,
                friends:user.friends,
                followers: user.followers,
                following: user.following,
                socials: user.socials,
                bio: user.bio,
            }
        })
    } catch (error) {
        res.status(400).send(error.message) 
    }
}

const editInfo = async (req, res) => {
    try {
        const user = await User.findOne({_id:req.user.id})
        const {picture, status, bio, name, username, email, socials } = req.body
        if(picture !== '') user.picture = picture
        if(status !== '') user.status = status
        if(user.name !== name) user.name = name
        if(user.bio !== bio) user.bio = bio
        if(user.username !== username.toLowerCase()) {
            usernameExist = await User.findOne({username: username.toLowerCase()})
            if(usernameExist) return res.status(400).send(`the username ${username} is not available.`) 
            user.username = username 
        }
        if(user.email !== email) {
            emailExist = await User.findOne({email: email.toLowerCase()})
            if(emailExist) return res.status(400).send("this email is already registered.") 
            user.email = email
        }
        if(socials){
            user.socials = []
            for(const key in socials){
                user.socials.push({[key]: socials[key]})
            }
        }
        const usr = await user.save()
        res.send({
            message: 'Info updated successfully',
            data: {
                id:usr._id,
                name: usr.name,
                email: usr.email,
                picture: usr.picture,
                status: usr.status,
                phonenumber: usr.phonenumber,
                username:usr.username,
                friends:usr.friends,
                followers: usr.followers,
                following: usr.following,
                socials: user.socials,
                bio: user.bio,
            }
        })
    } catch (err) {
        res.status(400).send(err.message) 
    }
}

const changePassword = async (req, res) =>{
    try{
        // const user = req.user.id
        const user = await User.findById(req.user.id)
        // const {currentpassword, newpassword} = req.body
        const currentpassword = req.body["current-password"]
        const newpassword = req.body["new-password"]
        const isCurrPassValid = await bcrypt.compare(currentpassword, user.password)
        if(!isCurrPassValid) return res.status(400).send('Password invalid.')
        if(!validator.isStrongPassword(newpassword)) return res.status(400).send('Password is not strong.')  
        const isNewPassExistAsCurr = await bcrypt.compare(newpassword, user.password)      
        if(isNewPassExistAsCurr) return res.status(400).send('New password should not be same as your current password.') 
        user.password = await bcrypt.hash(newpassword, 12)    
        await user.save()
        res.status(200).send({
            message: 'Password changed successfully!',
            data:{
                currentpassword,
                newpassword
            }
        })
    } catch(err){
        res.status(400).send(err)
        // console.log(err.message)
    }
}


const search = async (req, res) =>{
    try {
        const keyword = req.query.q
        const username = req.query.u
        let message
        if(!keyword && !username) throw new Error('provide a search query first')
        let users    

        if(username){
            message = 'username'
            users = await User.find({
                $text:{
                    $search:username
                }
            })
            .sort({updatedAt:-1}).select('-password')
            .find({
                _id:{ $ne:req.user._id }
            })  
        } 
        else if(keyword){
            message = 'keyword'
            // console.log('keyword')
            users = await User.find({
                $or:[
                    {name:{$regex:keyword, $options:'i'}},
                    {username:{$regex:keyword, $options:'i'}},
                ]
            })
            .sort({updatedAt:-1}).select('-password')
            .find({
                _id:{ $ne:req.user._id }
            })  
        }   
        res.send({
            message,
            data:users
        })
    } catch (err) {
        res.status(400).send(err.message) 
    }
}



const logout = async (req, res) =>{
    try{
        res.clearCookie("refreshtoken", { path: "api/v1/refreshtoken"})
        res.send(`logged out!`)
    } catch(err){
        res.status(400).send(err.message)
    }
}

const refreshToken = async (req, res) => {
    try {
        const refresh_token = req.cookies.refreshtoken
        if(!refresh_token) res.send("please login!!!")
        const decoded_obj = await jwt.verify(refresh_token, process.env.REFRESH_TOKEN_SECRET)
        const user = await User.findById({_id: decoded_obj.id})
        if(!user) throw new Error('User not found!')
        const access_token = await jwt.sign({id:user._id}, process.env.ACCESS_TOKEN_SECRET, {expiresIn:'1d'})
        res.send({
            message: 'Login successful',
            data: {
                id:user._id,
                name: user.name,
                email: user.email,
                picture: user.picture,
                status: user.status,
                token: access_token,
                phonenumber: user.phonenumber,
                username:user.username,
                socials:user.socials,
                friends:user.friends,
                followers:user.followers,
                following:user.following,
                requests:user.requests,
                notifications:user.notifications
            }
        })                  
    } catch (error) {
        res.status(400).send('badrequest') 
    }
}

module.exports = {register, login, logout, refreshToken, editInfo, search, changePassword}




