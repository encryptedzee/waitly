// Real licensed editorial stock photographs. These are illustrative scenes,
 // never customer endorsements and never inserted into a creator's published content.
export const editorialPhotos=Object.freeze({
 hero:{id:34774358,credit:'Matheus Bertelli',alt:'Colleagues collaborating on laptops at a shared workspace'},
 business:{id:4623089,credit:'Ketut Subiyanto',alt:'A team discussing ideas around a laptop'},
 affiliate:{id:7857532,credit:'Kampus Production',alt:'Small business owners preparing online orders'},
 students:{id:10498787,credit:'Micah Eleazar',alt:'Students working on an assignment with laptops and documents'},
 university:{id:5965687,credit:'Charlotte May',alt:'Students collaborating with laptops on university steps'},
 research:{id:7868972,credit:'Pavel Danilyuk',alt:'A team reviewing printed charts and research data'},
 hr:{id:5668863,credit:'Sora Shimazaki',alt:'Two professionals in a job interview'},
 freelance:{id:7034419,credit:'George Milton',alt:'A freelancer working at a home office desk'},
 community:{id:6590928,credit:'cottonbro studio',alt:'Volunteers working together to prepare donations'},
 event:{id:35335992,credit:'This And No Internet',alt:'An audience listening to a speaker at a conference'},
 agency:{id:29267514,credit:'Matheus Bertelli',alt:'A creative team meeting around laptops'},
 personal:{id:7034386,credit:'George Milton',alt:'A woman working on a laptop at home'},
 files:{id:8441819,credit:'Kampus Production',alt:'Documents and a laptop arranged on a desk'},
 poll:{id:590022,credit:'Lukas Blazek',alt:'A hand reviewing a printed survey spreadsheet'}
});
const byKind={offer:'affiliate',affiliate:'affiliate',survey:'research',feedback:'business',poll:'poll',files:'files',service:'freelance',job:'hr',find_work:'freelance',community:'community',event:'event',milestones:'agency',approval:'business',task:'personal',attendance:'university',custom:'personal'};
const bySector={'Businesses':'business','Affiliate Marketing':'affiliate','Students':'students','Researchers':'research','Universities':'university','HR departments':'hr','Freelancers':'freelance','NGOs':'community','Event organizers':'event','Agencies':'agency','Individuals':'personal'};
export function editorialPhoto(kind,sector){return editorialPhotos[bySector[sector]||byKind[kind]||kind]||editorialPhotos.personal}
export function photoUrl(photo,width=900){return 'https://images.pexels.com/photos/'+photo.id+'/pexels-photo-'+photo.id+'.jpeg?auto=compress&cs=tinysrgb&w='+width}
export const photoSource=photo=>'https://www.pexels.com/photo/'+photo.id+'/';
