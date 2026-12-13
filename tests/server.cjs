// Local tests only. The server never connects to Firebase.
const Server=require('firebase-server')
const server=new Server({port:5499,address:'127.0.0.1'},'127.0.0.1:5499',{})
server.setRules(require('../database.rules.json'))
