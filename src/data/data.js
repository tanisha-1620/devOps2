export const inventory = [
  { type:"A+", units:142, capacity:200, expiring:8 },
  { type:"A-", units:34, capacity:80, expiring:2 },
  { type:"B+", units:98, capacity:160, expiring:5 },
  { type:"B-", units:19, capacity:60, expiring:1 },
  { type:"AB+", units:55, capacity:100, expiring:3 },
  { type:"AB-", units:11, capacity:40, expiring:0 },
  { type:"O+", units:178, capacity:220, expiring:12 },
  { type:"O-", units:47, capacity:120, expiring:4 },
];

export const donors = [
  { name:"Rahul", type:"A+", city:"Pune" },
  { name:"Priya", type:"O+", city:"Mumbai" }
];

export const requests = [
  { hospital:"City Hospital", type:"A+", units:5, status:"Pending" }
];

export const campaigns = [
  { name:"Blood Camp 1", location:"Pune", date:"10 Apr" }
];

export const auditLog = [
  { action:"Added donor", user:"Admin", time:"10:00 AM" }
];