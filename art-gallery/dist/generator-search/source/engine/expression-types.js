// Velocity is inferred through Transform, Add and Mix; an explicit type preserves ambiguous
// legacy inputs such as Fluid, which can supply either scalars or velocity.
const vectorOps=new Set(['vectorAdd','directionField','gradient','curl','vector','vectorMix','vectorTransform','vectorChannel']);
export function isVectorExpression(node){
 return !!node&&(vectorOps.has(node.op)||node.op==='fluidChannel'&&node.channel==='velocity'||node.op==='transform'&&(node.inputType==='velocity'||isVectorExpression(node.a))||['add','mix'].includes(node.op)&&(node.inputType==='velocity'||acceptsVelocity(node.a)&&acceptsVelocity(node.b)&&(isVectorExpression(node.a)||isVectorExpression(node.b))));
}
export const acceptsVelocity=node=>node?.op==='fluid'||isVectorExpression(node)||node?.op==='transform'&&acceptsVelocity(node.a);
